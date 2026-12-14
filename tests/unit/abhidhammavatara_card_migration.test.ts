import { describe, expect, it } from "vitest";
import { normalizeAvataraProgress } from "../../src/abhidhammavatara/storage.js";

const card = (over: Record<string, unknown>) => ({
  cardId: "c1",
  phase: "review",
  intervalDays: 0,
  easeFactor: 2.5,
  reps: 0,
  lapses: 0,
  dueAt: 1000,
  lastReviewAt: 900,
  ...over,
});

const levelOf = (c: Record<string, unknown>) =>
  normalizeAvataraProgress({ cardStates: { c1: card(c) } }).cardStates["c1"]!.level;

describe("card migration to the shared ladder", () => {
  it("keeps an explicit level, clamped to 0..5", () => {
    expect(levelOf({ level: 4 })).toBe(4);
    expect(levelOf({ level: 9 })).toBe(5);
    expect(levelOf({ level: -2 })).toBe(0);
    expect(levelOf({ level: 2.7 })).toBe(2);
  });

  it("derives the level of a legacy review card from its interval", () => {
    expect(levelOf({ intervalDays: 20 })).toBe(5);
    expect(levelOf({ intervalDays: 14 })).toBe(5);
    expect(levelOf({ intervalDays: 7 })).toBe(4);
    expect(levelOf({ intervalDays: 3 })).toBe(3);
    expect(levelOf({ intervalDays: 1 })).toBe(2);
    expect(levelOf({ intervalDays: 0 })).toBe(0);
  });

  it("starts legacy cards that are not in review at level 0", () => {
    expect(levelOf({ phase: "learning", intervalDays: 20 })).toBe(0);
    expect(levelOf({ phase: "relearning", intervalDays: 20 })).toBe(0);
    expect(levelOf({ phase: "new", intervalDays: 20 })).toBe(0);
  });

  it("keeps the due date and history of a legacy card", () => {
    const out = normalizeAvataraProgress({
      cardStates: { c1: card({ intervalDays: 6, reps: 3, lapses: 1, dueAt: 5555, lastReviewAt: 4444 }) },
    }).cardStates["c1"]!;
    expect(out.level).toBe(3);
    expect(out.intervalDays).toBe(6);
    expect(out.reps).toBe(3);
    expect(out.lapses).toBe(1);
    expect(out.dueAt).toBe(5555);
    expect(out.lastReviewAt).toBe(4444);
  });
});
