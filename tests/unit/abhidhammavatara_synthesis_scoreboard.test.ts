// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  createEmptyAvataraProgress,
  mergeAvataraProgress,
  parseAvataraBackupJson,
  serializeAvataraBackupJson,
} from "../../src/abhidhammavatara/storage.js";
import { PARAMATTHA_TILE_MAP, PARAMATTHA_TILES_170 } from "../../src/abhidhammavatara/synthesis-catalog.js";
import {
  CLASSIFY_CATEGORIES,
  CLASSIFY_CATEGORY_SCORE,
  CLASSIFY_DIVISION_SCORE,
  createEmptyChallengeStats,
  evaluateClassify,
  generateClassifyChallenge,
  getClassifyDivisionOptions,
  mergeChallengeStats,
  mulberry32,
  recordChallengeResult,
  sanitizeChallengeStats,
  summarizeChallengeStats,
} from "../../src/abhidhammavatara/synthesis-challenge.js";
import { AvataraSynthesisChallengeView } from "../../src/abhidhammavatara/synthesis-challenge-view.js";
import { createEmptySynthesisProgress } from "../../src/abhidhammavatara/synthesis-engine.js";
import type { AvataraSynthesisProgress, ChallengeStats } from "../../src/abhidhammavatara/synthesis-types.js";
import { AvataraSynthesisView } from "../../src/abhidhammavatara/synthesis-view.js";

describe("classify engine", () => {
  it("always picks a real tile; all four categories appear; nibbana is rare", () => {
    const seen = new Map<string, number>();
    for (let seed = 1; seed <= 600; seed++) {
      const ch = generateClassifyChallenge(mulberry32(seed));
      const tile = PARAMATTHA_TILE_MAP.get(ch.tileId)!;
      expect(tile).toBeDefined();
      seen.set(tile.hierarchy.category, (seen.get(tile.hierarchy.category) ?? 0) + 1);
    }
    for (const c of CLASSIFY_CATEGORIES) expect(seen.get(c) ?? 0).toBeGreaterThan(0);
    expect(seen.get("nibbana")!).toBeLessThan(seen.get("citta")!);
  });

  it("falls back to nibbana when the roll exceeds every weight", () => {
    expect(PARAMATTHA_TILE_MAP.get(generateClassifyChallenge(() => 0.999999).tileId)!.hierarchy.category).toBe(
      "nibbana"
    );
    expect(PARAMATTHA_TILE_MAP.get(generateClassifyChallenge(() => 0).tileId)!.hierarchy.category).toBe("citta");
  });

  it("every tile's division is offered by getClassifyDivisionOptions (all 170, 3 languages)", () => {
    for (const lang of ["pt", "en", "es"] as const) {
      for (const t of PARAMATTHA_TILES_170) {
        const ids = getClassifyDivisionOptions(t.hierarchy.category, lang).map((d) => d.id);
        expect(ids).toContain(t.hierarchy.divisionId);
      }
    }
  });

  it("scores 60 for the full path, 20 for category only, 0 for a wrong category; hint halves", () => {
    const tile = PARAMATTHA_TILES_170.find((t) => t.hierarchy.category === "citta")!;
    const ch = { kind: "classify" as const, tileId: tile.id };
    const right = evaluateClassify(ch, "citta", tile.hierarchy.divisionId, false);
    expect(right).toMatchObject({ correct: true, categoryCorrect: true, divisionCorrect: true });
    expect(right.score).toBe(CLASSIFY_CATEGORY_SCORE + CLASSIFY_DIVISION_SCORE);
    const half = evaluateClassify(ch, "citta", tile.hierarchy.divisionId, true);
    expect(half.score).toBe(30);
    const catOnly = evaluateClassify(ch, "citta", "no-such-division", false);
    expect(catOnly).toMatchObject({ correct: false, categoryCorrect: true, divisionCorrect: false, score: 20 });
    const wrong = evaluateClassify(ch, "rupa", null, false);
    expect(wrong).toMatchObject({ correct: false, categoryCorrect: false, divisionCorrect: false, score: 0 });
    expect(wrong.correctCategory).toBe("citta");
    expect(wrong.correctDivisionId).toBe(tile.hierarchy.divisionId);
    // a right division id under the wrong category never counts
    expect(evaluateClassify(ch, "rupa", tile.hierarchy.divisionId, false).divisionCorrect).toBe(false);
  });
});

describe("scoreboard helpers", () => {
  it("record: streak, best streak, per-kind counters; input is not mutated", () => {
    const s0 = createEmptyChallengeStats();
    const s1 = recordChallengeResult(s0, "pair", true, 60);
    const s2 = recordChallengeResult(s1, "pair", true, 60);
    const s3 = recordChallengeResult(s2, "classify", false, 0);
    expect(s0.kinds.pair.answered).toBe(0);
    expect(s2).toMatchObject({ streak: 2, bestStreak: 2 });
    expect(s3).toMatchObject({ streak: 0, bestStreak: 2 });
    expect(s3.kinds.pair).toEqual({ answered: 2, correct: 2, score: 120 });
    expect(s3.kinds.classify).toEqual({ answered: 1, correct: 0, score: 0 });
    expect(summarizeChallengeStats(s3)).toEqual({ score: 120, answered: 3, correct: 2 });
  });

  it("sanitize: garbage → empty; clamps, floors, correct ≤ answered, best ≥ streak", () => {
    expect(sanitizeChallengeStats(null)).toEqual(createEmptyChallengeStats());
    expect(sanitizeChallengeStats("x")).toEqual(createEmptyChallengeStats());
    expect(sanitizeChallengeStats({ kinds: 5 })).toEqual(createEmptyChallengeStats());
    const s = sanitizeChallengeStats({
      streak: 4.9,
      bestStreak: 1,
      kinds: {
        pair: { answered: 3, correct: 99, score: -5 },
        classify: { answered: "7", correct: NaN, score: Infinity },
        concomitance: null,
      },
    });
    expect(s.streak).toBe(4);
    expect(s.bestStreak).toBe(4);
    expect(s.kinds.pair).toEqual({ answered: 3, correct: 3, score: 0 });
    expect(s.kinds.classify).toEqual({ answered: 0, correct: 0, score: 0 });
    expect(s.kinds.concomitance).toEqual({ answered: 0, correct: 0, score: 0 });
  });

  it("merge: counters take the max, streak follows the newer side, best is the max", () => {
    const a: ChallengeStats = recordChallengeResult(createEmptyChallengeStats(), "pair", true, 60);
    let b = createEmptyChallengeStats();
    for (let i = 0; i < 3; i++) b = recordChallengeResult(b, "classify", true, 60);
    b = recordChallengeResult(b, "classify", false, 0);
    const m = mergeChallengeStats(a, b);
    expect(m.streak).toBe(1);
    expect(m.bestStreak).toBe(3);
    expect(m.kinds.pair.answered).toBe(1);
    expect(m.kinds.classify).toEqual({ answered: 4, correct: 3, score: 180 });
  });
});

describe("scoreboard persistence (storage)", () => {
  const withChallenge = (updatedAt: number, c?: ChallengeStats) => {
    const snap = createEmptyAvataraProgress(updatedAt);
    const synth: AvataraSynthesisProgress = { ...createEmptySynthesisProgress(), ...(c ? { challenge: c } : {}) };
    return { ...snap, synthesis: synth };
  };
  const one = recordChallengeResult(createEmptyChallengeStats(), "classify", true, 60);
  const two = recordChallengeResult(one, "pair", true, 60);

  it("round-trips through the JSON backup; absent stays absent", () => {
    const back = parseAvataraBackupJson(serializeAvataraBackupJson(withChallenge(5, two)));
    expect(back.synthesis!.challenge).toEqual(two);
    const none = parseAvataraBackupJson(serializeAvataraBackupJson(withChallenge(5)));
    expect(none.synthesis!.challenge).toBeUndefined();
  });

  it("a corrupted stored scoreboard is sanitised instead of crashing", () => {
    const json = serializeAvataraBackupJson(withChallenge(5, two));
    const raw = JSON.parse(json);
    const target = raw.snapshot ?? raw;
    target.synthesis.challenge = { streak: "bad", kinds: { pair: { answered: -3 } } };
    const back = parseAvataraBackupJson(JSON.stringify(raw));
    expect(back.synthesis!.challenge).toEqual(createEmptyChallengeStats());
  });

  it("merge keeps whichever side has a scoreboard, and merges when both do", () => {
    expect(mergeAvataraProgress(withChallenge(1), withChallenge(2)).synthesis!.challenge).toBeUndefined();
    expect(mergeAvataraProgress(withChallenge(2, one), withChallenge(1)).synthesis!.challenge).toEqual(one);
    expect(mergeAvataraProgress(withChallenge(1), withChallenge(2, one)).synthesis!.challenge).toEqual(one);
    const newerA = mergeAvataraProgress(withChallenge(9, one), withChallenge(1, two)).synthesis!.challenge!;
    expect(newerA.streak).toBe(1);
    expect(newerA.kinds.pair.answered).toBe(1);
    const newerB = mergeAvataraProgress(withChallenge(1, one), withChallenge(9, two)).synthesis!.challenge!;
    expect(newerB.streak).toBe(2);
    expect(newerB.kinds.classify.answered).toBe(1);
  });
});

describe("classify view + persisted scoreboard", () => {
  let host: HTMLElement;
  beforeEach(() => {
    document.body.innerHTML = "";
    host = document.createElement("div");
    document.body.appendChild(host);
  });
  const q = <T extends HTMLElement>(s: string) => host.querySelector<T>(s)!;

  /** Mount straight into classify with a seed whose tile category is known. */
  const mountClassify = (seed: number, lang: "pt" | "en" | "es" = "en") => {
    const v = new AvataraSynthesisChallengeView(mulberry32(seed));
    v.mount(host, lang);
    q('[data-ch-kind="classify"]').click();
    const key = generateClassifyChallenge(mulberry32(seed));
    // newChallenge() consumed the same stream after the first concomitance draw → recompute by reading the card
    return { v, key };
  };

  /** Find a seed whose classify tile is in a multi-division category (cetasika/rupa/citta). */
  const findSeed = (multi: boolean): number => {
    for (let seed = 1; seed < 500; seed++) {
      const v = new AvataraSynthesisChallengeView(mulberry32(seed));
      const h = document.createElement("div");
      v.mount(h, "en");
      h.querySelector<HTMLElement>('[data-ch-kind="classify"]')!.click();
      const name = h.querySelector("[data-ch-classify-card] strong")!.textContent!;
      const tile = PARAMATTHA_TILES_170.find((t) => t.paliName === name)!;
      const isMulti = getClassifyDivisionOptions(tile.hierarchy.category, "en").length > 1;
      if (isMulti === multi) return seed;
    }
    throw new Error("no seed");
  };

  const currentTile = () =>
    PARAMATTHA_TILES_170.find((t) => t.paliName === q("[data-ch-classify-card] strong").textContent)!;

  it("full path: category → division → feedback with the correct path and lakkhaṇa, then next", () => {
    const { v } = mountClassify(findSeed(true));
    expect(v).toBeDefined();
    expect(host.querySelectorAll("[data-ch-cat]")).toHaveLength(4);
    expect(host.querySelector("[data-ch-div]")).toBeNull();
    const tile = currentTile();
    q(`[data-ch-cat="${tile.hierarchy.category}"]`).click();
    expect(host.querySelectorAll("[data-ch-div]").length).toBeGreaterThan(1);
    expect(host.querySelectorAll<HTMLButtonElement>("[data-ch-cat]")[0]!.disabled).toBe(true);
    q(`[data-ch-div="${tile.hierarchy.divisionId}"]`).click();
    expect(q("[data-ch-verdict]").textContent).toContain(tile.sabhavaLakkhana.en);
    expect(host.textContent).toContain("+60");
    expect(q("[data-ch-accuracy]").textContent).toBe("100%");
    expect(q("[data-ch-score]").textContent).toBe("60");
    q("[data-ch-next]").click();
    expect(host.querySelector("[data-ch-verdict]")).toBeNull();
    expect(host.querySelector("[data-ch-div]")).toBeNull();
  });

  it("a wrong division gives partial credit; a wrong category ends the round at once", () => {
    mountClassify(findSeed(true));
    let tile = currentTile();
    q(`[data-ch-cat="${tile.hierarchy.category}"]`).click();
    const wrongDiv = [...host.querySelectorAll<HTMLElement>("[data-ch-div]")].find(
      (b) => b.dataset.chDiv !== tile.hierarchy.divisionId
    )!;
    wrongDiv.click();
    expect(q("[data-ch-score]").textContent).toBe("20");
    expect(q("[data-ch-accuracy]").textContent).toBe("0%");
    q("[data-ch-next]").click();
    tile = currentTile();
    const wrongCat = CLASSIFY_CATEGORIES.find((c) => c !== tile.hierarchy.category)!;
    q(`[data-ch-cat="${wrongCat}"]`).click();
    expect(host.querySelector("[data-ch-div]")).toBeNull();
    expect(q("[data-ch-verdict]")).not.toBeNull();
    expect(q("[data-ch-score]").textContent).toBe("20");
  });

  it("a single-division category skips step 2 and still scores in full", () => {
    mountClassify(findSeed(false));
    const tile = currentTile();
    q(`[data-ch-cat="${tile.hierarchy.category}"]`).click();
    expect(host.querySelector("[data-ch-div]")).toBeNull();
    expect(q("[data-ch-score]").textContent).toBe("60");
  });

  it("hint reveals the gloss, can be used once, and halves the score", () => {
    mountClassify(findSeed(false));
    const tile = currentTile();
    expect(host.querySelector("[data-ch-hint-text]")).toBeNull();
    q("[data-ch-hint]").click();
    expect(q("[data-ch-hint-text]").textContent).toContain(tile.gloss.en);
    expect(q<HTMLButtonElement>("[data-ch-hint]").disabled).toBe(true);
    q(`[data-ch-cat="${tile.hierarchy.category}"]`).click();
    expect(q("[data-ch-score]").textContent).toBe("30");
    // after the answer the gloss stays visible and the hint button is gone
    expect(host.querySelector("[data-ch-hint]")).toBeNull();
    q("[data-ch-next]").click();
    expect(host.querySelector("[data-ch-hint-text]")).toBeNull();
  });

  it.each(["pt", "en", "es"] as const)("is localised in %s", (lang) => {
    mountClassify(findSeed(true), lang);
    expect(host.querySelectorAll('[data-ch-kind]')).toHaveLength(3);
    expect(q("[data-ch-hint]").textContent!.length).toBeGreaterThan(5);
    expect(q(".av-ch-title").textContent!.length).toBeGreaterThan(10);
    expect(q("[data-ch-accuracy]").textContent).toBe("—");
  });

  it("the scoreboard survives remounts and is reported through onStats", () => {
    const seen: ChallengeStats[] = [];
    const v = new AvataraSynthesisChallengeView(mulberry32(3));
    v.mount(host, "en", createEmptyChallengeStats(), (n) => seen.push(n));
    q('[data-ch-kind="pair"]').click();
    q('[data-ch-answer="yes"]').click();
    expect(seen).toHaveLength(1);
    expect(seen[0]!.kinds.pair.answered).toBe(1);
    // a fresh view, mounted with the persisted stats, shows them
    const v2 = new AvataraSynthesisChallengeView(mulberry32(3));
    v2.mount(host, "en", seen[0]!);
    expect(q("[data-ch-score]").textContent).toBe(String(summarizeChallengeStats(seen[0]!).score));
    expect(host.textContent).toContain("1");
  });

  it("through the full synthesis view: answers are written into progress.challenge and kept by canvas edits", () => {
    const root = document.createElement("div");
    document.body.appendChild(root);
    const view = new AvataraSynthesisView();
    let progress = createEmptySynthesisProgress();
    const cb = {
      onUpdateSynthesis: (n: AvataraSynthesisProgress) => {
        progress = n;
        view.render(root, progress, "en", cb);
      },
    };
    view.render(root, progress, "en", cb);
    root.querySelector<HTMLButtonElement>('[data-synth-mode="challenge"]')!.click();
    root.querySelector<HTMLButtonElement>('[data-ch-kind="pair"]')!.click();
    root.querySelector<HTMLButtonElement>('[data-ch-answer="yes"]')!.click();
    expect(progress.challenge!.kinds.pair.answered).toBe(1);
    // the persisted score is what is shown after the re-render
    expect(Number(root.querySelector("[data-ch-score]")!.textContent)).toBe(
      summarizeChallengeStats(progress.challenge!).score
    );
    // editing the canvas afterwards must not drop the scoreboard
    root.querySelector<HTMLButtonElement>('[data-synth-mode="canvas"]')!.click();
    root.querySelector<HTMLButtonElement>('[data-add-tile="ct_01"]')!.click();
    expect(progress.placedTiles).toHaveLength(1);
    expect(progress.challenge!.kinds.pair.answered).toBe(1);
  });
});
