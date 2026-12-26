import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyImportedProgress,
  AVATARA_FALLBACK_STORAGE_KEY,
  AVATARA_META_STORAGE_KEY,
  AvataraProgressStore,
  buildProgressMetaMirror,
  createEmptyAvataraProgress,
  createEmptyGameProgress,
  mergeAvataraProgress,
  normalizeAvataraProgress,
  parseAvataraBackupJson,
  synthesisOf,
} from "../../src/abhidhammavatara/storage.js";
import { createEmptySynthesisProgress } from "../../src/abhidhammavatara/synthesis-engine.js";
import type { AvataraProgressSnapshot, GameChallengeRecord, GameSessionHistoryEntry } from "../../src/abhidhammavatara/types.js";

// ── A minimal IndexedDB double: one object store, async callbacks like the real API ──
type Req = { result?: unknown; onsuccess?: () => void; onerror?: () => void; onupgradeneeded?: () => void };

function fakeIndexedDb(mode: "ok" | "open-throws" | "open-error" | "tx-throws" | "tx-error" | "get-error" | "put-error" | "abort") {
  const data = new Map<string, unknown>();
  const db = {
    objectStoreNames: { contains: () => true },
    createObjectStore: () => undefined,
    close: () => undefined,
    transaction: () => {
      if (mode === "tx-throws") throw new Error("boom");
      const tx: { oncomplete?: () => void; onerror?: () => void; onabort?: () => void; objectStore: () => unknown } = {
        objectStore: () => ({
          get: (key: string) => {
            const req: Req = {};
            if (mode === "abort") return req; // only the transaction reports it
            setTimeout(() => {
              if (mode === "get-error") req.onerror?.();
              else {
                req.result = data.get(key);
                req.onsuccess?.();
              }
            }, 0);
            return req;
          },
          put: (value: unknown, key: string) => {
            if (mode === "abort") return;
            if (mode === "put-error") {
              setTimeout(() => tx.onerror?.(), 0);
              return;
            }
            data.set(key, value);
            setTimeout(() => tx.oncomplete?.(), 0);
          },
        }),
      };
      if (mode === "tx-error") setTimeout(() => tx.onerror?.(), 0);
      if (mode === "abort") setTimeout(() => tx.onabort?.(), 0);
      return tx;
    },
  };
  return {
    data,
    open: () => {
      const req: Req = {};
      setTimeout(() => {
        if (mode === "open-error") {
          (req as { onerror?: () => void }).onerror?.();
          return;
        }
        req.result = db;
        req.onupgradeneeded?.();
        req.onsuccess?.();
      }, 0);
      if (mode === "open-throws") throw new Error("no idb");
      return req;
    },
  };
}

class FakeChannel {
  static instances: FakeChannel[] = [];
  static throwOnPost = false;
  listeners: Array<() => void> = [];
  constructor(public name: string) {
    FakeChannel.instances.push(this);
  }
  postMessage(): void {
    if (FakeChannel.throwOnPost) throw new Error("closed");
  }
  addEventListener(_: string, fn: () => void): void {
    this.listeners.push(fn);
  }
  removeEventListener(_: string, fn: () => void): void {
    this.listeners = this.listeners.filter((f) => f !== fn);
  }
}

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    key: () => null,
    removeItem: (k: string) => void map.delete(k),
    setItem: (k: string, v: string) => void map.set(k, String(v)),
  } as Storage;
}

const DAY = 86_400_000;
const NOW = new Date(2026, 0, 10, 12).getTime();

const record = (over: Partial<GameChallengeRecord> = {}): GameChallengeRecord => ({
  challengeId: "ch1",
  mode: "lakkhana_upama",
  chapter: 1,
  attempts: 2,
  correct: 1,
  bestScore: 10,
  mastered: false,
  lastPlayedAt: NOW,
  ...over,
});

const session = (over: Partial<GameSessionHistoryEntry> = {}): GameSessionHistoryEntry => ({
  id: "s1",
  mode: "lakkhana_upama",
  chapterFilter: null,
  score: 5,
  correct: 2,
  total: 3,
  playedAt: NOW,
  ...over,
});

afterEach(() => {
  vi.unstubAllGlobals();
  FakeChannel.throwOnPost = false;
  FakeChannel.instances = [];
});

describe("normalizeAvataraProgress: malformed input is cleaned, not trusted", () => {
  it("drops invalid placed tiles, duplicate instances, and unknown rule or milestone codes", () => {
    const raw = {
      synthesis: {
        placedTiles: [
          null,
          "x",
          { instanceId: "a", tileId: "ci_01", x: 10, y: 20 },
          { instanceId: "a", tileId: "ci_01", x: 1, y: 1 },
          { instanceId: "", tileId: "ci_01" },
          { instanceId: "b", tileId: "not_a_tile" },
          { instanceId: "c", tileId: "ci_02" },
        ],
        discoveredRuleCodes: ["R1", "R1", 7],
        discoveredMilestones: ["m1", null],
        validBondsFormed: -3,
        invalidAttempts: 2.9,
      },
    };
    const out = normalizeAvataraProgress(raw).synthesis!;
    expect(out.placedTiles.map((t) => t.instanceId)).toEqual(["a", "c"]);
    expect(out.placedTiles[0]).toMatchObject({ x: 10, y: 20 });
    expect(out.placedTiles[1]).toMatchObject({ x: 24, y: 24 });
    expect(out.discoveredRuleCodes).toEqual(["R1"]);
    expect(out.discoveredMilestones).toEqual(["m1"]);
    expect(out.validBondsFormed).toBe(0);
    expect(out.invalidAttempts).toBe(2);
  });

  it("sanitizes game history: records, session entries, and the missed queue", () => {
    const raw = {
      game: {
        records: {
          ok: record(),
          bad: "nope",
        },
        missedQueue: ["q1", "q1", 5, "q2"],
        recentSessions: [
          session(),
          null,
          { id: "x", mode: "not_a_mode", playedAt: 1 },
          { id: 5, mode: "lakkhana_upama" },
        ],
      },
    };
    const game = normalizeAvataraProgress(raw).game;
    expect(Object.keys(game.records)).toEqual(["ok"]);
    expect(game.missedQueue).toEqual(["q1", "q2"]);
    expect(game.recentSessions.map((s) => s.id)).toEqual(["s1"]);
  });

  it("falls back to an empty game when the game field is not an object", () => {
    const game = normalizeAvataraProgress({ game: 42 }).game;
    expect(game.records).toEqual({});
    expect(game.recentSessions).toEqual([]);
  });
});

describe("mergeAvataraProgress: game, synthesis, and verse quest branches", () => {
  const base = () => createEmptyAvataraProgress(NOW);

  it("merges duplicate challenge records by taking the best of each field", () => {
    const a: AvataraProgressSnapshot = {
      ...base(),
      game: { ...createEmptyGameProgress(), records: { c1: record({ attempts: 5, correct: 1, bestScore: 3, mastered: true, lastPlayedAt: 10 }) } },
    };
    const b: AvataraProgressSnapshot = {
      ...base(),
      game: { ...createEmptyGameProgress(), records: { c1: record({ attempts: 2, correct: 4, bestScore: 9, mastered: false, lastPlayedAt: 20 }), c2: record({ challengeId: "c2" }) } },
    };
    const merged = mergeAvataraProgress(a, b).game.records;
    expect(merged["c1"]).toMatchObject({ attempts: 5, correct: 4, bestScore: 9, mastered: true, lastPlayedAt: 20 });
    expect(merged["c2"]).toBeDefined();
  });

  it("keeps the newer side's mode streak and de-duplicates sessions by id, newest first", () => {
    const older = createEmptyGameProgress();
    const newerStats = {
      ...older.modeStats,
      lakkhana_upama: { ...older.modeStats.lakkhana_upama, currentStreak: 4, lastPlayedAt: 900, played: 9 },
    };
    const a: AvataraProgressSnapshot = {
      ...base(),
      updatedAt: 1,
      game: { ...older, modeStats: { ...older.modeStats, lakkhana_upama: { ...older.modeStats.lakkhana_upama, currentStreak: 1, lastPlayedAt: 100 } }, recentSessions: [session({ id: "s1", playedAt: 100 })], missedQueue: ["m1"] },
    };
    const b: AvataraProgressSnapshot = {
      ...base(),
      updatedAt: 2,
      game: { ...older, modeStats: newerStats, recentSessions: [session({ id: "s1", playedAt: 100 }), session({ id: "s2", playedAt: 500 })], missedQueue: ["m1", "m2"] },
    };
    const merged = mergeAvataraProgress(a, b).game;
    expect(merged.modeStats.lakkhana_upama.currentStreak).toBe(4);
    expect(merged.modeStats.lakkhana_upama.played).toBe(9);
    expect(merged.recentSessions.map((s) => s.id)).toEqual(["s2", "s1"]);
    expect(merged.missedQueue).toEqual(["m1", "m2"]);
  });

  it("keeps the placed tiles of the newer synthesis board", () => {
    const placed = (id: string) => ({ ...createEmptySynthesisProgress(), placedTiles: [{ instanceId: id, tileId: "ci_01", x: 1, y: 1 }] });
    const older: AvataraProgressSnapshot = { ...base(), updatedAt: 1, synthesis: placed("old") };
    const newer: AvataraProgressSnapshot = { ...base(), updatedAt: 9, synthesis: placed("new") };
    expect(mergeAvataraProgress(older, newer).synthesis!.placedTiles[0]!.instanceId).toBe("new");
    expect(mergeAvataraProgress(newer, older).synthesis!.placedTiles[0]!.instanceId).toBe("new");
    expect(mergeAvataraProgress(older, base()).synthesis).toBeDefined();
  });

  it("keeps the verse quest from whichever side is present or newer", () => {
    const vq = (xp: number) => normalizeAvataraProgress({ verseQuest: { xp } }).verseQuest!;
    const onlyA = mergeAvataraProgress({ ...base(), verseQuest: vq(5) }, base());
    expect(onlyA.verseQuest!.xp).toBe(5);
    const onlyB = mergeAvataraProgress(base(), { ...base(), verseQuest: vq(7) });
    expect(onlyB.verseQuest!.xp).toBe(7);
    const bothNewerA = mergeAvataraProgress({ ...base(), updatedAt: 9, verseQuest: vq(3) }, { ...base(), updatedAt: 1, verseQuest: vq(8) });
    expect(bothNewerA.verseQuest!.xp).toBe(8);
    const bothNewerB = mergeAvataraProgress({ ...base(), updatedAt: 1, verseQuest: vq(3) }, { ...base(), updatedAt: 9, verseQuest: vq(8) });
    expect(bothNewerB.verseQuest!.xp).toBe(8);
  });

  it("keeps the newer card state, and on a tie the one with more reps", () => {
    const card = (over: Record<string, unknown>) => ({
      cardId: "c1",
      phase: "review" as const,
      level: 2,
      intervalDays: 1,
      easeFactor: 2.5,
      reps: 1,
      lapses: 0,
      dueAt: 1,
      lastReviewAt: 100,
      ...over,
    });
    const a = { ...base(), cardStates: { c1: card({ lastReviewAt: 200, reps: 1 }) } };
    const b = { ...base(), cardStates: { c1: card({ lastReviewAt: 100, reps: 9 }) } };
    expect(mergeAvataraProgress(a, b).cardStates["c1"]!.lastReviewAt).toBe(200);
    const tieA = { ...base(), cardStates: { c1: card({ lastReviewAt: 100, reps: 9 }) } };
    const tieB = { ...base(), cardStates: { c1: card({ lastReviewAt: 100, reps: 2 }) } };
    expect(mergeAvataraProgress(tieB, tieA).cardStates["c1"]!.reps).toBe(9);
    expect(mergeAvataraProgress(tieA, tieB).cardStates["c1"]!.reps).toBe(9);
  });
});

describe("applyImportedProgress and metadata mirror", () => {
  it("replace strategy stamps the incoming snapshot with the current time", () => {
    const before = Date.now();
    const out = applyImportedProgress(createEmptyAvataraProgress(1), { ...createEmptyAvataraProgress(2), updatedAt: 2 }, "replace");
    expect(out.updatedAt).toBeGreaterThanOrEqual(before);
  });

  it("builds the meta mirror with game totals", () => {
    const snap = normalizeAvataraProgress({
      game: { modeStats: { lakkhana_upama: { played: 2, correct: 1, totalScore: 40, bestStreak: 1, currentStreak: 0, lastPlayedAt: 1 } } },
    });
    const meta = buildProgressMetaMirror(snap);
    expect(meta.schemaVersion).toBe(1);
    expect(meta.readUnitsCount).toBe(0);
    expect(meta.reviewedCardsCount).toBe(0);
    expect(meta.totalGameScore).toBe(40);
  });

  it("rejects a backup with the wrong module or a non-object payload", () => {
    expect(() => parseAvataraBackupJson("null")).toThrow("Backup payload must be a JSON object.");
    expect(() => parseAvataraBackupJson("5")).toThrow("Backup payload must be a JSON object.");
    expect(() => parseAvataraBackupJson("[]")).toThrow("Incompatible");
    expect(() => parseAvataraBackupJson(JSON.stringify({ schemaVersion: 1, module: "other" }))).toThrow("Incompatible");
    expect(() => parseAvataraBackupJson("{not json")).toThrow("not valid JSON");
  });
});

describe("AvataraProgressStore with IndexedDB and BroadcastChannel", () => {
  beforeEach(() => {
    vi.stubGlobal("BroadcastChannel", FakeChannel);
  });

  it("saves to IndexedDB and the local fallback, and loads the newer side back", async () => {
    vi.stubGlobal("indexedDB", fakeIndexedDb("ok"));
    const st = memoryStorage();
    const store = new AvataraProgressStore(st);
    const saved = await store.save({ ...createEmptyAvataraProgress(1), readUnitIds: ["u1"] });
    expect(saved.readUnitIds).toEqual(["u1"]);
    expect(st.getItem(AVATARA_FALLBACK_STORAGE_KEY)).toContain("u1");
    expect(st.getItem(AVATARA_META_STORAGE_KEY)).toContain("schemaVersion");
    const loaded = await store.load();
    expect(loaded.readUnitIds).toEqual(["u1"]);
  });

  it("merges an older local copy with a newer IndexedDB copy when both exist", async () => {
    const idb = fakeIndexedDb("ok");
    vi.stubGlobal("indexedDB", idb);
    const st = memoryStorage();
    const store = new AvataraProgressStore(st);
    await store.save({ ...createEmptyAvataraProgress(1), readUnitIds: ["from-idb"] });
    st.setItem(AVATARA_FALLBACK_STORAGE_KEY, JSON.stringify({ ...createEmptyAvataraProgress(0), updatedAt: 0, readUnitIds: ["from-local"] }));
    const loaded = await store.load();
    expect(loaded.readUnitIds).toEqual(["from-idb"]);
    // when the local copy is newer, the merge keeps both sides' reads
    st.setItem(AVATARA_FALLBACK_STORAGE_KEY, JSON.stringify({ ...createEmptyAvataraProgress(0), updatedAt: Date.now() + 10_000, readUnitIds: ["from-local"] }));
    const merged = await store.load();
    expect(merged.readUnitIds.sort()).toEqual(["from-idb", "from-local"]);
  });

  it("falls back to local storage, then to an empty snapshot, when IndexedDB is unavailable", async () => {
    vi.stubGlobal("indexedDB", fakeIndexedDb("open-throws"));
    const st = memoryStorage();
    const store = new AvataraProgressStore(st);
    expect((await store.load()).readUnitIds).toEqual([]);
    st.setItem(AVATARA_FALLBACK_STORAGE_KEY, JSON.stringify({ ...createEmptyAvataraProgress(1), readUnitIds: ["local"] }));
    expect((await store.load()).readUnitIds).toEqual(["local"]);
  });

  it("treats open errors, transaction errors, and failed writes as no IndexedDB", async () => {
    for (const mode of ["open-error", "tx-throws", "tx-error", "get-error", "put-error", "abort"] as const) {
      vi.stubGlobal("indexedDB", fakeIndexedDb(mode));
      const st = memoryStorage();
      const store = new AvataraProgressStore(st);
      const saved = await store.save({ ...createEmptyAvataraProgress(1), readUnitIds: ["x"] });
      expect(saved.readUnitIds).toEqual(["x"]);
      expect(st.getItem(AVATARA_FALLBACK_STORAGE_KEY)).not.toBeNull();
      expect((await store.load()).readUnitIds).toEqual(["x"]);
    }
  });

  it("clear empties IndexedDB and removes both local mirrors, and is a no-op without storage", async () => {
    const idb = fakeIndexedDb("ok");
    vi.stubGlobal("indexedDB", idb);
    const st = memoryStorage();
    const store = new AvataraProgressStore(st);
    await store.save({ ...createEmptyAvataraProgress(1), readUnitIds: ["gone"] });
    await store.clear();
    expect(st.getItem(AVATARA_FALLBACK_STORAGE_KEY)).toBeNull();
    expect(st.getItem(AVATARA_META_STORAGE_KEY)).toBeNull();
    expect((await store.load()).readUnitIds).toEqual([]);

    const noStorage = new AvataraProgressStore(null);
    await expect(noStorage.clear()).resolves.toBeUndefined();
  });

  it("notifies other tabs on save and ignores a closed channel", async () => {
    vi.stubGlobal("indexedDB", fakeIndexedDb("ok"));
    const store = new AvataraProgressStore(memoryStorage());
    const onUpdate = vi.fn();
    const stop = store.subscribeExternal(onUpdate);
    const channel = FakeChannel.instances[0]!;
    channel.listeners.forEach((fn) => fn());
    expect(onUpdate).toHaveBeenCalledTimes(1);
    stop();
    expect(channel.listeners).toHaveLength(0);

    FakeChannel.throwOnPost = true;
    await expect(store.save(createEmptyAvataraProgress(1))).resolves.toBeDefined();
  });

  it("works without BroadcastChannel and without IndexedDB", async () => {
    vi.unstubAllGlobals();
    vi.stubGlobal("BroadcastChannel", undefined);
    vi.stubGlobal("indexedDB", undefined);
    const store = new AvataraProgressStore(memoryStorage());
    const stop = store.subscribeExternal(() => undefined);
    expect(typeof stop).toBe("function");
    stop();
    expect((await store.load()).readUnitIds).toEqual([]);
    await expect(store.save(createEmptyAvataraProgress(1))).resolves.toBeDefined();
  });

  it("creates the IndexedDB store on first open and copes with an unusable localStorage", async () => {
    const created = vi.fn();
    const db = {
      objectStoreNames: { contains: () => false },
      createObjectStore: created,
      close: () => undefined,
      transaction: () => {
        const tx: { oncomplete?: () => void; objectStore: () => unknown } = {
          objectStore: () => ({
            get: () => ({}),
            put: () => setTimeout(() => tx.oncomplete?.(), 0),
          }),
        };
        return tx;
      },
    };
    vi.stubGlobal("indexedDB", {
      open: () => {
        const req: Req = {};
        setTimeout(() => {
          req.result = db;
          req.onupgradeneeded?.();
          req.onsuccess?.();
        }, 0);
        return req;
      },
    });
    const broken = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    } as unknown as Storage;
    const store = new AvataraProgressStore(broken);
    await store.save(createEmptyAvataraProgress(1));
    expect(created).toHaveBeenCalledWith("snapshots");
    await expect(store.clear()).resolves.toBeUndefined();
    expect(DAY).toBeGreaterThan(0);
  });
});

describe("remaining storage edge paths", () => {
  it("drops non-object card states and treats a non-object snapshot as empty", () => {
    const out = normalizeAvataraProgress({ cardStates: { good: { phase: "review", intervalDays: 2 }, bad: "nope" } });
    expect(Object.keys(out.cardStates)).toEqual(["good"]);
    expect(normalizeAvataraProgress(null).readUnitIds).toEqual([]);
  });

  it("applies the merge strategy by merging current and incoming progress", () => {
    const current: AvataraProgressSnapshot = { ...createEmptyAvataraProgress(1), readUnitIds: ["a"] };
    const incoming: AvataraProgressSnapshot = { ...createEmptyAvataraProgress(2), readUnitIds: ["b"] };
    const out = applyImportedProgress(current, incoming, "merge");
    expect(out.readUnitIds.sort()).toEqual(["a", "b"]);
  });

  it("reads the default window.localStorage when none is injected", async () => {
    vi.stubGlobal("indexedDB", undefined);
    window.localStorage.setItem(AVATARA_FALLBACK_STORAGE_KEY, JSON.stringify({ ...createEmptyAvataraProgress(1), readUnitIds: ["from-window"] }));
    const store = new AvataraProgressStore();
    expect((await store.load()).readUnitIds).toEqual(["from-window"]);
    window.localStorage.removeItem(AVATARA_FALLBACK_STORAGE_KEY);
  });

  it("works with no usable storage at all: no fallback is read and nothing is written", async () => {
    vi.stubGlobal("indexedDB", undefined);
    const descriptor = Object.getOwnPropertyDescriptor(window, "localStorage")!;
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new Error("denied");
      },
    });
    try {
      const store = new AvataraProgressStore();
      expect((await store.load()).readUnitIds).toEqual([]);
      await expect(store.save(createEmptyAvataraProgress(1))).resolves.toBeDefined();
      await expect(store.clear()).resolves.toBeUndefined();
    } finally {
      Object.defineProperty(window, "localStorage", descriptor);
    }
  });

  it("ignores a corrupt local fallback and keeps going", async () => {
    vi.stubGlobal("indexedDB", undefined);
    const st = memoryStorage();
    st.setItem(AVATARA_FALLBACK_STORAGE_KEY, "{not json");
    const store = new AvataraProgressStore(st);
    expect((await store.load()).readUnitIds).toEqual([]);
  });

  it("runs without a sync channel when BroadcastChannel cannot be constructed", () => {
    vi.stubGlobal(
      "BroadcastChannel",
      class {
        constructor() {
          throw new Error("unsupported");
        }
      }
    );
    const store = new AvataraProgressStore(memoryStorage());
    const stop = store.subscribeExternal(() => undefined);
    expect(typeof stop).toBe("function");
  });
});

describe("normalize: each malformed field falls back to a safe default", () => {
  it("ignores non-array and non-object shapes in every list", () => {
    const out = normalizeAvataraProgress({
      synthesis: {
        placedTiles: [{ instanceId: 5, tileId: "ci_01" }, { instanceId: "p", tileId: 9 }, { instanceId: "q", tileId: "ci_01" }],
        discoveredRuleCodes: "not-an-array",
        discoveredMilestones: 5,
        challenge: { correct: 1, total: 2 },
      },
      cardStates: { c1: { phase: "bogus", intervalDays: 1 } },
      notes: { u1: "plain text", u2: { text: "   " }, u3: { text: "kept", updatedAt: 3 } },
      game: {
        records: { r1: { mode: "not_a_mode" }, r2: { mode: "lakkhana_upama", challengeId: "", attempts: 1 } },
        recentSessions: [{ id: "s9", mode: "lakkhana_upama", chapterFilter: "two", playedAt: 1 }],
      },
    });
    expect(out.synthesis!.placedTiles.map((t) => t.instanceId)).toEqual(["q"]);
    expect(out.synthesis!.discoveredRuleCodes).toEqual([]);
    expect(out.synthesis!.discoveredMilestones).toEqual([]);
    expect(out.synthesis!.challenge).toBeDefined();
    expect(out.cardStates["c1"]!.phase).toBe("new");
    expect(Object.keys(out.notes)).toEqual(["u3"]);
    expect(out.game.records["r2"]!.challengeId).toBe("r2");
    expect(out.game.recentSessions[0]!.chapterFilter).toBeNull();
  });
});

describe("merge: the branches where only one side has data", () => {
  const base = () => createEmptyAvataraProgress(NOW);
  const card = (cardId: string, reps: number) => ({
    cardId,
    phase: "review" as const,
    level: 1,
    intervalDays: 1,
    easeFactor: 2.5,
    reps,
    lapses: 0,
    dueAt: 1,
    lastReviewAt: 1,
  });

  it("keeps a card that exists on only one side, and the later study date and its stats", () => {
    const a = { ...base(), cardStates: { onlyA: card("onlyA", 1) }, studyStats: { ...base().studyStats, lastStudyDate: "2026-01-02", streakDays: 2, totalReviews: 4 } };
    const b = { ...base(), cardStates: { onlyB: card("onlyB", 1) }, studyStats: { ...base().studyStats, lastStudyDate: "2026-01-05", streakDays: 1, totalReviews: 9 } };
    const merged = mergeAvataraProgress(a, b);
    expect(Object.keys(merged.cardStates).sort()).toEqual(["onlyA", "onlyB"]);
    expect(merged.studyStats.lastStudyDate).toBe("2026-01-05");
    expect(merged.studyStats.totalReviews).toBe(9);
    expect(mergeAvataraProgress(b, a).studyStats.lastStudyDate).toBe("2026-01-05");
  });

  it("keeps the study stats of the side with the same date, taking the best counts", () => {
    const same = { ...base().studyStats, lastStudyDate: "2026-01-05", reviewedToday: 3, correctToday: 2, streakDays: 4, totalReviews: 7 };
    const other = { ...base().studyStats, lastStudyDate: "2026-01-05", reviewedToday: 5, correctToday: 1, streakDays: 2, totalReviews: 3 };
    const merged = mergeAvataraProgress({ ...base(), studyStats: same }, { ...base(), studyStats: other });
    expect(merged.studyStats).toMatchObject({ reviewedToday: 5, correctToday: 2, streakDays: 4, totalReviews: 7, lastStudyDate: "2026-01-05" });
  });

  it("keeps the newer note when the incoming one is older", () => {
    const a = { ...base(), notes: { u1: { unitId: "u1", text: "newer", updatedAt: 50 } } };
    const b = { ...base(), notes: { u1: { unitId: "u1", text: "older", updatedAt: 10 } } };
    expect(mergeAvataraProgress(a, b).notes["u1"]!.text).toBe("newer");
  });

  it("merges synthesis challenge stats from one or both sides, in either order", () => {
    const challenge = (score: number) => ({ ...createEmptySynthesisProgress().challenge, bestScore: score } as never);
    const withChallenge = (updatedAt: number, score: number | null) => ({
      ...base(),
      updatedAt,
      synthesis: { ...createEmptySynthesisProgress(), ...(score === null ? {} : { challenge: challenge(score) }) },
    });
    const newerWithA = mergeAvataraProgress(withChallenge(9, 5), withChallenge(1, 7));
    expect(newerWithA.synthesis!.challenge).toBeDefined();
    const newerWithB = mergeAvataraProgress(withChallenge(1, 5), withChallenge(9, 7));
    expect(newerWithB.synthesis!.challenge).toBeDefined();
    expect(mergeAvataraProgress(withChallenge(1, null), withChallenge(2, 3)).synthesis!.challenge).toBeDefined();
    expect(mergeAvataraProgress(withChallenge(2, 3), withChallenge(1, null)).synthesis!.challenge).toBeDefined();
    expect(mergeAvataraProgress(withChallenge(1, null), withChallenge(2, null)).synthesis!.challenge).toBeUndefined();
  });
});

describe("last branches: non-array board, numeric chapter filter, missing synthesis", () => {
  it("treats a non-array placed-tiles field as an empty board and keeps numeric chapter filters", () => {
    const out = normalizeAvataraProgress({
      synthesis: { placedTiles: "not-a-list" },
      game: { recentSessions: [{ id: "s2", mode: "lakkhana_upama", chapterFilter: 2, playedAt: 3 }] },
    });
    expect(out.synthesis!.placedTiles).toEqual([]);
    expect(out.game.recentSessions[0]!.chapterFilter).toBe(2);
  });

  it("merges when one side has no synthesis at all", () => {
    const withSynth = { ...createEmptyAvataraProgress(NOW), synthesis: createEmptySynthesisProgress() };
    const withoutSynth = { ...createEmptyAvataraProgress(NOW), synthesis: undefined } as unknown as AvataraProgressSnapshot;
    expect(mergeAvataraProgress(withoutSynth, withSynth).synthesis).toBeDefined();
    expect(mergeAvataraProgress(withSynth, withoutSynth).synthesis).toBeDefined();
  });
});

describe("synthesisOf", () => {
  it("returns the board when present and an empty one for older snapshots", () => {
    const board = createEmptySynthesisProgress();
    expect(synthesisOf({ ...createEmptyAvataraProgress(NOW), synthesis: board })).toBe(board);
    expect(synthesisOf({ ...createEmptyAvataraProgress(NOW), synthesis: undefined } as unknown as AvataraProgressSnapshot).placedTiles).toEqual([]);
  });
});
