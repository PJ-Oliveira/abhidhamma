import { describe, expect, it } from "vitest";
import { PARAMATTHA_TILES_170 } from "../../src/abhidhammavatara/synthesis-catalog.js";
import { mulberry32 } from "../../src/abhidhammavatara/synthesis-challenge.js";
import {
  acceptTerm,
  allTetradItems,
  applyTetradOutcome,
  buildTetradSession,
  countTetradMastered,
  evaluateTetradChoose,
  evaluateTetradType,
  foldTerm,
  tetradChoices,
  tetradKey,
  tetradMastered,
  tetradModeFor,
  TETRAD_LABELS,
  TETRAD_SIDES,
  TETRAD_SESSION,
  tetradTile,
} from "../../src/abhidhammavatara/tetrad-engine.js";
import { createEmptyVerseQuest } from "../../src/abhidhammavatara/verse-quest-engine.js";
import type { VerseState } from "../../src/abhidhammavatara/verse-quest-types.js";

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;
const st = (level: number, dueAt: number, intervalDays = 3): VerseState => ({
  level, intervalDays, dueAt, lapses: 0, attempts: 1, correct: 1, lastAt: NOW,
});

describe("four criteria — items", () => {
  it("680 items: 170 realities × 4 criteria, each key unique", () => {
    const items = allTetradItems();
    expect(items).toHaveLength(PARAMATTHA_TILES_170.length * 4);
    expect(new Set(items.map((i) => i.key)).size).toBe(680);
    expect(items[0]!.key).toBe(tetradKey(PARAMATTHA_TILES_170[0]!.id, "top"));
    expect(TETRAD_SIDES).toEqual(["top", "right", "bottom", "left"]);
  });

  it("every criterion has a label in each language", () => {
    for (const side of TETRAD_SIDES) for (const l of ["pt", "en", "es"] as const) expect(TETRAD_LABELS[side][l].length).toBeGreaterThan(5);
  });

  it("choices: four distinct texts, the true one included, distractors are other realities' texts (3 languages, 60 items)", () => {
    const items = allTetradItems();
    for (const lang of ["pt", "en", "es"] as const) {
      for (let i = 0; i < 60; i++) {
        const item = items[(i * 11) % items.length]!;
        const choices = tetradChoices(item, lang, mulberry32(i + 1));
        expect(choices).toHaveLength(4);
        expect(new Set(choices).size).toBe(4);
        expect(choices).toContain(tetradTile(item).edges[item.side].attribute[lang]);
      }
    }
  });

  it("choose evaluation is exact on the attribute text", () => {
    const item = allTetradItems()[0]!;
    const tile = tetradTile(item);
    const right = tile.edges[item.side].attribute.en;
    expect(evaluateTetradChoose(item, "en", right)).toMatchObject({ passed: true, accuracy: 1, exact: true });
    expect(evaluateTetradChoose(item, "en", right + "x")).toMatchObject({ passed: false, accuracy: 0 });
  });

  it("typed evaluation: whole label, any segment, diacritics optional, wrong spelling fails", () => {
    const item = allTetradItems().find((i) => tetradTile(i).edges[i.side].paliLabel.includes("·"))!;
    const label = tetradTile(item).edges[item.side].paliLabel;
    const segments = label.split(/[·/,;]/).map((x) => x.trim()).filter(Boolean);
    expect(evaluateTetradType(item, label)).toMatchObject({ passed: true, exact: true });
    expect(evaluateTetradType(item, segments[0]!.normalize("NFD").replace(/[̀-ͯ]/g, ""))).toMatchObject({ passed: true });
    expect(evaluateTetradType(item, "zzzz")).toMatchObject({ passed: false, accuracy: 0 });
    expect(evaluateTetradType(item, "   ")).toMatchObject({ passed: false });
    const single = allTetradItems().find((i) => !tetradTile(i).edges[i.side].paliLabel.includes("·"))!;
    expect(acceptTerm(tetradTile(single).edges[single.side].paliLabel, tetradTile(single).edges[single.side].paliLabel)).toBe(true);
  });

  it("foldTerm drops punctuation and diacritics and lowercases", () => {
    expect(foldTerm("Saṅghaṭṭana-rasa")).toBe("sanghattanarasa");
    expect(foldTerm("  ... ")).toBe("");
  });
});

describe("four criteria — scheduling", () => {
  it("new items are asked in choose mode; once learned they switch to typed recall", () => {
    expect(tetradModeFor(undefined)).toBe("choose");
    expect(tetradModeFor(st(0, NOW))).toBe("choose");
    expect(tetradModeFor(st(1, NOW))).toBe("type");
    expect(tetradModeFor(st(3, NOW))).toBe("type");
  });

  it("session: due items first (most overdue first), then new items, capped and side-interleaved", () => {
    const items = allTetradItems();
    const p = createEmptyVerseQuest(NOW);
    const dueA = items[10]!;
    const dueB = items[20]!;
    const progress = {
      ...p,
      tetrads: {
        [dueA.key]: st(1, NOW - 5 * DAY),
        [dueB.key]: st(3, NOW - DAY),
        [items[30]!.key]: st(3, NOW + DAY), // not due
      },
    };
    const session = buildTetradSession(progress, NOW, TETRAD_SESSION, mulberry32(9));
    expect(session).toHaveLength(TETRAD_SESSION);
    expect(session[0]!.key).toBe(dueA.key);
    expect(session[1]!.key).toBe(dueB.key);
    expect(session.some((s) => s.key === items[30]!.key)).toBe(false);
    const fresh = session.slice(2);
    expect(new Set(fresh.map((s) => s.side)).size).toBeGreaterThanOrEqual(2);
    expect(new Set(session.map((s) => s.key)).size).toBe(session.length);
  });

  it("when the due list already fills the session, no new items are added", () => {
    const items = allTetradItems();
    const progress = {
      ...createEmptyVerseQuest(NOW),
      tetrads: Object.fromEntries(items.slice(0, 12).map((it) => [it.key, st(1, NOW - DAY)])),
    };
    const session = buildTetradSession(progress, NOW, 10);
    expect(session).toHaveLength(10);
    expect(session.every((s) => progress.tetrads[s.key] !== undefined)).toBe(true);
  });

  it("session with nothing due and everything learned returns an empty list", () => {
    const all = allTetradItems();
    const progress = { ...createEmptyVerseQuest(NOW), tetrads: Object.fromEntries(all.map((it) => [it.key, st(3, NOW + DAY)])) };
    expect(buildTetradSession(progress, NOW, 10)).toEqual([]);
  });

  it("session falls back to default size and Math.random", () => {
    const s = buildTetradSession(createEmptyVerseQuest(NOW), NOW);
    expect(s).toHaveLength(TETRAD_SESSION);
  });

  it("applyTetradOutcome stores the item under its key and advances the ladder; mastery needs level 3 and 14 days", () => {
    const item = allTetradItems()[5]!;
    let progress = applyTetradOutcome(createEmptyVerseQuest(NOW), item, 1, { passed: true, accuracy: 1, exact: true }, NOW);
    expect(progress.tetrads[item.key]).toMatchObject({ level: 1, correct: 1 });
    progress = applyTetradOutcome(progress, item, 3, { passed: true, accuracy: 1, exact: true }, NOW + DAY);
    expect(progress.tetrads[item.key]!.level).toBe(3);
    expect(tetradMastered(progress.tetrads[item.key])).toBe(false);
    progress = { ...progress, tetrads: { ...progress.tetrads, [item.key]: st(3, NOW, 14) } };
    expect(tetradMastered(progress.tetrads[item.key])).toBe(true);
    expect(countTetradMastered(progress)).toBe(1);
  });
});
