import { describe, expect, it } from "vitest";
import { createEmptyAvataraProgress } from "../../src/abhidhammavatara/storage.js";
import {
  applyCardReview,
  computeChapterStudySummary,
  getDueAvataraCards,
  localDayString,
  toggleUnitRead,
} from "../../src/abhidhammavatara/study-engine.js";
import type { AvataraDataset, AvataraProgressSnapshot, AvataraSrsCard, AvataraSrsCardState } from "../../src/abhidhammavatara/types.js";

const NOW = new Date(2026, 0, 10, 12).getTime();
const T = { pt: "p", en: "e", es: "x" };

const card = (id: string, chapter: number, dimension: string): AvataraSrsCard =>
  ({ id, chapter, unitId: "u", dimension, paliTerm: id, prompt: T, answer: T, mulaAnchor: "a" }) as unknown as AvataraSrsCard;

const dataset = {
  acts: [],
  chapters: [
    { chapter: 1, act: "act1_citta_matrix" },
    { chapter: 2, act: "act2_cetasika_matrix" },
  ],
  units: [],
  cards: [
    card("a", 1, "definition"),
    card("b", 1, "function"),
    card("c", 2, "definition"),
    card("d", 2, "function"),
  ],
  games: [],
} as unknown as AvataraDataset;

const state = (over: Partial<AvataraSrsCardState> & { cardId: string }): AvataraSrsCardState => ({
  phase: "review",
  level: 3,
  intervalDays: 3,
  easeFactor: 2.5,
  reps: 1,
  lapses: 0,
  dueAt: NOW - 1,
  lastReviewAt: NOW - 100,
  ...over,
});

const progressWith = (cardStates: Record<string, AvataraSrsCardState>): AvataraProgressSnapshot => ({
  ...createEmptyAvataraProgress(NOW),
  cardStates,
});

describe("study queue filters and priority", () => {
  it("returns only cards due now, with no state counted as due", () => {
    const p = progressWith({ a: state({ cardId: "a", dueAt: NOW + 10 }) });
    const ids = getDueAvataraCards(dataset, p, {}, NOW).map((c) => c.id);
    expect(ids).toEqual(["b", "c", "d"]);
  });

  it("filters by act, by dimension, and by chapter", () => {
    const p = progressWith({});
    expect(getDueAvataraCards(dataset, p, { act: "act2_cetasika_matrix" }, NOW).map((c) => c.id)).toEqual(["c", "d"]);
    expect(getDueAvataraCards(dataset, p, { dimension: "function" }, NOW).map((c) => c.id)).toEqual(["b", "d"]);
    expect(getDueAvataraCards(dataset, p, { chapter: 1, dimension: "definition" }, NOW).map((c) => c.id)).toEqual(["a"]);
  });

  it("ranks learning and relearning first, then review by due date, then new cards", () => {
    const p = progressWith({
      a: state({ cardId: "a", phase: "review", dueAt: NOW - 500 }),
      b: state({ cardId: "b", phase: "relearning", dueAt: NOW - 1 }),
      c: state({ cardId: "c", phase: "learning", dueAt: NOW - 1 }),
      d: state({ cardId: "d", phase: "review", dueAt: NOW - 900 }),
    });
    // learning/relearning (b, c by chapter), then review by due date (d earlier than a)
    expect(getDueAvataraCards(dataset, p, {}, NOW).map((c) => c.id)).toEqual(["b", "c", "d", "a"]);
  });

  it("puts review cards before new cards, and keeps new cards in chapter order", () => {
    const p = progressWith({ a: state({ cardId: "a", phase: "review", dueAt: NOW - 5 }) });
    expect(getDueAvataraCards(dataset, p, {}, NOW).map((c) => c.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("sorts equal-due review cards by chapter, before new cards", () => {
    const p = progressWith({
      c: state({ cardId: "c", phase: "review", dueAt: NOW - 1 }),
      a: state({ cardId: "a", phase: "review", dueAt: NOW - 1 }),
    });
    expect(getDueAvataraCards(dataset, p, {}, NOW).map((c) => c.id)).toEqual(["a", "c", "b", "d"]);
  });
});

describe("study progress helpers", () => {
  it("counts a second review on the same day from a zero streak as one day of streak", () => {
    const today = localDayString(NOW);
    const p = {
      ...createEmptyAvataraProgress(NOW),
      studyStats: { totalReviews: 0, reviewedToday: 0, correctToday: 0, streakDays: 0, lastStudyDate: today },
    };
    const out = applyCardReview(p, "a", 3, NOW);
    expect(out.studyStats.streakDays).toBe(1);
    expect(out.studyStats.reviewedToday).toBe(1);
  });

  it("toggles a unit read on and off", () => {
    const once = toggleUnitRead(createEmptyAvataraProgress(NOW), "u1", NOW);
    expect(once.readUnitIds).toEqual(["u1"]);
    const twice = toggleUnitRead(once, "u1", NOW + 1);
    expect(twice.readUnitIds).toEqual([]);
  });
});

describe("study streak and summary edge cases", () => {
  it("keeps the streak on a second same-day review and counts only good answers as correct", () => {
    const today = localDayString(NOW);
    const p = {
      ...createEmptyAvataraProgress(NOW),
      studyStats: { totalReviews: 3, reviewedToday: 1, correctToday: 1, streakDays: 3, lastStudyDate: today },
    };
    const out = applyCardReview(p, "a", 1, NOW);
    expect(out.studyStats.streakDays).toBe(3);
    expect(out.studyStats.reviewedToday).toBe(2);
    expect(out.studyStats.correctToday).toBe(1);
  });

  it("reports zero percent for a chapter with no cards", () => {
    const summary = computeChapterStudySummary(dataset, createEmptyAvataraProgress(NOW), 99, NOW);
    expect(summary.totalCards).toBe(0);
    expect(summary.progressPct).toBe(0);
  });
});
