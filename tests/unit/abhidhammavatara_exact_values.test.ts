/** Exact values and boundaries of the study engines, where running the code is not enough to notice a mistake. */
import { describe, expect, it } from "vitest";
import { createEmptyAvataraAnkiState, mergeAvataraAnkiStates, normalizeAvataraAnkiState } from "../../src/abhidhammavatara/anki-engine.js";
import { recordGameSessionSummary } from "../../src/abhidhammavatara/game-engine.js";
import { createEmptyAvataraProgress } from "../../src/abhidhammavatara/storage.js";
import { applyCardReview, computeChapterStudySummary, localDayString } from "../../src/abhidhammavatara/study-engine.js";
import { createEmptyVerseQuest, evaluateTyped } from "../../src/abhidhammavatara/verse-quest-engine.js";
import { parseSkeleton, parseWordGloss } from "../../src/abhidhammavatara/skeleton-engine.js";
import { allTetradItems, buildTetradSession, TETRAD_SIDES, tetradChoices, tetradTile } from "../../src/abhidhammavatara/tetrad-engine.js";
import { spreadConfusables } from "../../src/abhidhammavatara/confusion-engine.js";
import type { AvataraDataset } from "../../src/abhidhammavatara/types.js";

const DAY = 86_400_000;
const NOON = new Date(2026, 0, 31, 12).getTime(); // 31 January, local time

describe("study statistics", () => {
  it("days are written year-month-day, with January as 01", () => {
    expect(localDayString(NOON)).toBe("2026-01-31");
    expect(localDayString(new Date(2026, 11, 5).getTime())).toBe("2026-12-05");
  });

  it("the first review of a day counts as one, and the count starts again the next day", () => {
    let progress = createEmptyAvataraProgress(NOON);
    const reviewed: number[] = [];
    for (const at of [NOON, NOON + 1000, NOON + DAY]) {
      progress = applyCardReview(progress, "card", 3, at);
      reviewed.push(progress.studyStats.reviewedToday);
    }
    expect(reviewed).toEqual([1, 2, 1]);
    expect(progress.studyStats).toMatchObject({ totalReviews: 3, correctToday: 1, streakDays: 2, lastStudyDate: "2026-02-01" });
  });

  it("chapter progress counts units and cards together", () => {
    const dataset = {
      units: [{ id: "u1", chapter: 1 }, { id: "u2", chapter: 1 }, { id: "other", chapter: 2 }],
      cards: [{ id: "c1", chapter: 1 }, { id: "c2", chapter: 1 }],
    } as unknown as AvataraDataset;
    const progress = { ...createEmptyAvataraProgress(NOON), readUnitIds: ["u1", "other"] };
    expect(computeChapterStudySummary(dataset, progress, 1, NOON)).toMatchObject({ totalUnits: 2, totalCards: 2, readUnits: 1, progressPct: 25 });
  });
});

it("the hundred latest matches are kept, the newest first", () => {
  let progress = createEmptyAvataraProgress(NOON);
  for (let score = 0; score < 105; score++) {
    progress = recordGameSessionSummary(progress, { mode: "matrix" as never, chapterFilter: null, score, correct: 1, total: 1 }, NOON + score);
  }
  expect(progress.game.recentSessions.map((s) => s.score)).toEqual(Array.from({ length: 100 }, (_, i) => 104 - i));
});

describe("Anki cards", () => {
  const card = (over: object) => ({
    id: "v1", phase: "review", step: 0, intervalDays: 3, lapsedIntervalDays: 0, easeFactor: 2.5, reps: 4, lapses: 0, dueAt: NOON, lastReviewAt: NOON, ...over,
  });
  const state = (over: object) => ({ ...createEmptyAvataraAnkiState(NOON), cards: { v1: card(over) } }) as ReturnType<typeof createEmptyAvataraAnkiState>;

  it.each(["id", "phase", "step", "intervalDays", "lapsedIntervalDays", "easeFactor", "reps", "lapses", "dueAt", "lastReviewAt"])("a saved card whose %s is damaged is dropped", (field) => {
    expect(Object.keys(normalizeAvataraAnkiState(state({}), NOON).cards)).toEqual(["v1"]);
    expect(normalizeAvataraAnkiState(state({ [field]: null }), NOON).cards).toEqual({});
  });

  it.each([
    ["the later review wins", { lastReviewAt: NOON + 1, reps: 1 }, "incoming"],
    ["the earlier review loses", { lastReviewAt: NOON - 1, reps: 9 }, "current"],
    ["at the same moment, more repetitions win", { reps: 5 }, "incoming"],
    ["at the same moment, fewer repetitions lose", { reps: 3 }, "current"],
    ["a complete tie keeps the card already here", {}, "current"],
  ])("joining two states: %s", (_, over, winner) => {
    const current = state({});
    const incoming = state(over);
    expect(mergeAvataraAnkiStates(current, incoming).cards.v1).toBe((winner === "incoming" ? incoming : current).cards.v1);
  });
});

it("typed words in the wrong order: one of them counts as right, the first in the verse as missing", () => {
  const result = evaluateTyped(["citta", "rūpa"], "rūpa citta");
  expect(result.matched).toBe(1);
  expect(result.diffs.map((d) => d.expected)).toContain("citta");
  expect(result.diffs.find((d) => d.expected === "rūpa")).toMatchObject({ got: "rūpa", status: "exact" });
});

describe("word file and skeleton file", () => {
  it("a word entry with any one damaged field is skipped", () => {
    const good = ["mente", "mind", "mente", "r"];
    const forms: Record<string, unknown> = { citta: good };
    ["pt", "en", "es", "flag"].forEach((field, i) => (forms[field] = good.map((v, j) => (i === j ? 7 : v))));
    forms.unknownFlag = ["mente", "mind", "mente", "z"];
    expect([...parseWordGloss({ schemaVersion: 1, forms })!.keys()]).toEqual(["citta"]);
  });

  it("a skeleton file with any one wrong top-level field is rejected", () => {
    const file = { schemaVersion: 1, nodes: [], verses: [] };
    expect(parseSkeleton(file)).not.toBeNull();
    for (const damaged of [{ schemaVersion: 2 }, { nodes: {} }, { verses: {} }]) {
      expect(parseSkeleton({ ...file, ...damaged })).toBeNull();
    }
  });

  it("the verses of a node are listed by number, whatever their order in the file", () => {
    const nodes = [{ id: "c1", parent: null, pali: "citta", label: { pt: "a", en: "b", es: "c" } }];
    const verses = [15, 2, 10].map((n) => ({ n, node: "c1" }));
    expect(parseSkeleton({ schemaVersion: 1, nodes, verses })!.versesByNode.get("c1")).toEqual([2, 10, 15]);
  });
});

describe("tetrad order", () => {
  it("every answer takes part in the shuffle, the last one included", () => {
    const item = allTetradItems()[0]!;
    const choices = tetradChoices(item, "en", () => 0);
    expect(choices).toHaveLength(4);
    expect(choices[3]).toBe(tetradTile(item).edges[item.side].attribute.en);
  });

  it("every new item takes part in the shuffle of its criterion, the last one included", () => {
    const all = allTetradItems();
    const session = buildTetradSession(createEmptyVerseQuest(NOON), NOON, all.length, () => 0);
    for (const side of TETRAD_SIDES) {
      const ids = all.filter((it) => it.side === side).map((it) => it.tileId);
      expect(session.filter((it) => it.side === side).map((it) => it.tileId)).toEqual([...ids.slice(1), ids[0]]);
    }
  });

  it("three items are already enough to keep a confused pair apart", () => {
    expect(spreadConfusables(["a", "b", "c"], (x) => x, { "a|b": 1 })).toEqual(["a", "c", "b"]);
  });
});
