import { describe, expect, it } from "vitest";
import { selectGameQueue } from "../../src/abhidhammavatara/game-engine.js";
import { createEmptyGameProgress } from "../../src/abhidhammavatara/storage.js";

const pool = [
  { id: "a", chapter: 1 },
  { id: "b", chapter: 1 },
  { id: "c", chapter: 2 },
  { id: "d", chapter: 2 },
];

const rec = (over: Record<string, unknown>) => ({
  challengeId: "x",
  mode: "lakkhana_upama" as const,
  chapter: 1,
  attempts: 1,
  correct: 1,
  bestScore: 10,
  mastered: false,
  lastPlayedAt: 100,
  ...over,
});

describe("selectGameQueue ordering", () => {
  it("returns nothing for an empty pool or a chapter with no items", () => {
    expect(selectGameQueue([], createEmptyGameProgress(), null)).toEqual([]);
    expect(selectGameQueue(pool, createEmptyGameProgress(), 9)).toEqual([]);
  });

  it("filters by chapter and limits the queue", () => {
    const q = selectGameQueue(pool, createEmptyGameProgress(), 2, 1);
    expect(q.map((x) => x.id)).toEqual(["c"]);
  });

  it("puts missed items first, then unmastered, then fewer attempts, then older play, then pool order", () => {
    const progress = {
      ...createEmptyGameProgress(),
      missedQueue: ["d"],
      records: {
        a: rec({ mastered: true, attempts: 1, lastPlayedAt: 5 }),
        b: rec({ mastered: false, attempts: 3, lastPlayedAt: 50 }),
        c: rec({ mastered: false, attempts: 3, lastPlayedAt: 10 }),
      },
    };
    expect(selectGameQueue(pool, progress, null).map((x) => x.id)).toEqual(["d", "c", "b", "a"]);
  });

  it("breaks ties on attempts and last play time", () => {
    const progress = {
      ...createEmptyGameProgress(),
      records: {
        a: rec({ attempts: 4, lastPlayedAt: 1 }),
        b: rec({ attempts: 2, lastPlayedAt: 1 }),
        c: rec({ attempts: 2, lastPlayedAt: 0 }),
        d: rec({ attempts: 2, lastPlayedAt: 0 }),
      },
    };
    expect(selectGameQueue(pool, progress, null).map((x) => x.id)).toEqual(["c", "d", "b", "a"]);
  });
});
