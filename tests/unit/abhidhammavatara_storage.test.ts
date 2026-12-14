import { beforeEach, describe, expect, it } from "vitest";
import {
  applyImportedProgress,
  AVATARA_FALLBACK_STORAGE_KEY,
  AVATARA_META_STORAGE_KEY,
  AvataraProgressStore,
  createEmptyAvataraProgress,
  mergeAvataraProgress,
  parseAvataraBackupJson,
  serializeAvataraBackupJson,
} from "../../src/abhidhammavatara/storage.js";
import type { AvataraProgressSnapshot } from "../../src/abhidhammavatara/types.js";

function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear() {
      data.clear();
    },
    getItem(key: string) {
      return data.get(key) ?? null;
    },
    key(index: number) {
      return [...data.keys()][index] ?? null;
    },
    removeItem(key: string) {
      data.delete(key);
    },
    setItem(key: string, value: string) {
      data.set(key, String(value));
    },
  };
}

describe("Abhidhammāvatāra Storage & JSON Portability", () => {
  let memStorage: Storage;

  beforeEach(() => {
    memStorage = createMemoryStorage();
  });

  it("serializes and parses a valid JSON backup cleanly", () => {
    const snap: AvataraProgressSnapshot = {
      ...createEmptyAvataraProgress(1000),
      readUnitIds: ["u_ch01_1", "u_ch11_1"],
      notes: {
        u_ch11_1: { unitId: "u_ch11_1", text: "Nibbāna como sabhāvadhamma", updatedAt: 1000 },
      },
      studyStats: {
        totalReviews: 12,
        reviewedToday: 4,
        correctToday: 3,
        streakDays: 5,
        lastStudyDate: "2026-12-13",
      },
    };

    const json = serializeAvataraBackupJson(snap);
    const parsed = parseAvataraBackupJson(json);

    expect(parsed.module).toBe("study-abhidhammavatara");
    expect(parsed.readUnitIds).toEqual(["u_ch01_1", "u_ch11_1"]);
    expect(parsed.notes["u_ch11_1"]?.text).toBe("Nibbāna como sabhāvadhamma");
    expect(parsed.studyStats.streakDays).toBe(5);
  });

  it("rejects malformed JSON or incompatible backup modules", () => {
    expect(() => parseAvataraBackupJson("{not valid json")).toThrow();
    expect(() =>
      parseAvataraBackupJson(JSON.stringify({ schemaVersion: 1, module: "other-module" }))
    ).toThrow();
    expect(() =>
      parseAvataraBackupJson(JSON.stringify({ schemaVersion: 99, module: "study-abhidhammavatara" }))
    ).toThrow();
  });

  it("deterministically merges progress without losing newer reviews, notes, or higher scores", () => {
    const base = createEmptyAvataraProgress(1000);
    const snapA: AvataraProgressSnapshot = {
      ...base,
      updatedAt: 2000,
      readUnitIds: ["u_ch01_1"],
      cardStates: {
        c1: {
          cardId: "c1",
          phase: "review",
          level: 3,
          intervalDays: 4,
          easeFactor: 2.5,
          reps: 2,
          lapses: 0,
          dueAt: 5000,
          lastReviewAt: 2000,
        },
      },
      notes: {
        u_ch01_1: { unitId: "u_ch01_1", text: "Old note", updatedAt: 1000 },
      },
      game: {
        ...base.game,
        records: {
          mx_ch01: {
            challengeId: "mx_ch01",
            mode: "ekavidhadi_matrix",
            chapter: 1,
            attempts: 2,
            correct: 1,
            bestScore: 100,
            mastered: false,
            lastPlayedAt: 1500,
          },
        },
      },
    };

    const snapB: AvataraProgressSnapshot = {
      ...base,
      updatedAt: 3000,
      readUnitIds: ["u_ch02_1"],
      cardStates: {
        c1: {
          cardId: "c1",
          phase: "review",
          level: 3,
          intervalDays: 10,
          easeFactor: 2.6,
          reps: 3,
          lapses: 0,
          dueAt: 9000,
          lastReviewAt: 3000,
        },
      },
      notes: {
        u_ch01_1: { unitId: "u_ch01_1", text: "Newer exegetical note", updatedAt: 2500 },
      },
      game: {
        ...base.game,
        records: {
          mx_ch01: {
            challengeId: "mx_ch01",
            mode: "ekavidhadi_matrix",
            chapter: 1,
            attempts: 3,
            correct: 3,
            bestScore: 220,
            mastered: true,
            lastPlayedAt: 2800,
          },
        },
      },
    };

    const merged = mergeAvataraProgress(snapA, snapB);
    expect(merged.readUnitIds.sort()).toEqual(["u_ch01_1", "u_ch02_1"]);
    expect(merged.cardStates["c1"]?.intervalDays).toBe(10);
    expect(merged.notes["u_ch01_1"]?.text).toBe("Newer exegetical note");
    expect(merged.game.records["mx_ch01"]?.bestScore).toBe(220);
    expect(merged.game.records["mx_ch01"]?.mastered).toBe(true);

    const replaced = applyImportedProgress(snapA, snapB, "replace");
    expect(replaced.readUnitIds).toEqual(["u_ch02_1"]);
  });

  it("persists and reloads snapshots with isolated localStorage fallback and metadata mirror", async () => {
    const store = new AvataraProgressStore(memStorage);
    const initial = await store.load();
    expect(initial.readUnitIds).toEqual([]);

    const saved = await store.save({
      ...initial,
      readUnitIds: ["u_ch13_1"],
      studyStats: { ...initial.studyStats, streakDays: 3 },
    });

    expect(memStorage.getItem(AVATARA_FALLBACK_STORAGE_KEY)).toBeTruthy();
    const meta = JSON.parse(memStorage.getItem(AVATARA_META_STORAGE_KEY) || "{}");
    expect(meta.readUnitsCount).toBe(1);
    expect(meta.streakDays).toBe(3);

    const reloaded = await store.load();
    expect(reloaded.readUnitIds).toEqual(["u_ch13_1"]);
    expect(reloaded.updatedAt).toBe(saved.updatedAt);

    await store.clear();
    expect(memStorage.getItem(AVATARA_META_STORAGE_KEY)).toBeNull();
  });
});
