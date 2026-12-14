import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  applyVerseOutcome,
  BADGE_RULES,
  BOSS_SIZE,
  bossVictory,
  buildBossSession,
  buildDailySession,
  buildExercise,
  chapterStatus,
  comboMultiplier,
  computeXp,
  createEmptyVerseQuest,
  DEFAULT_DAILY_GOAL,
  evaluateCloze2,
  evaluateMeaning,
  evaluateTyped,
  evaluateTypedExercise,
  exerciseLevelFor,
  foldWord,
  isBossUnlocked,
  isDue,
  isMastered,
  LADDER_DAYS,
  masteredCount,
  mergeVerseQuest,
  newlyEarnedBadges,
  parseVerseBank,
  playerLevel,
  recordBossResult,
  recordVerseAnswer,
  sanitizeVerseQuest,
  verseWords,
  wordsOf,
  xpForLevel,
  type Cloze2Exercise,
  type MeaningExercise,
  type TypedExercise,
} from "../../src/abhidhammavatara/verse-quest-engine.js";
import { mulberry32 } from "../../src/abhidhammavatara/synthesis-challenge.js";
import type { VerseItem, VerseState } from "../../src/abhidhammavatara/verse-quest-types.js";

const raw = JSON.parse(readFileSync("data/srs/abhidhammavatara_verses.json", "utf-8"));
const BANK = parseVerseBank(raw)!;
const DAY = 86_400_000;
const T0 = new Date(2026, 0, 10, 12, 0, 0).getTime();

const v = (n: number, chapter: number, line: string): VerseItem => ({
  n,
  chapter,
  lines: [line, "Tatiyā pādā, catutthā pādā."],
  tr: { pt: `pt${n}`, en: `en${n}`, es: `es${n}` },
});
const mini = (): VerseItem[] => [
  v(1, 1, "Cittaṃ cetasikaṃ, rūpaṃ nibbānaṃ;"),
  v(2, 1, "Phasso vedanā, saññā cetanā;"),
  v(3, 1, "Ekaggatā jīvitaṃ, manasikāro;"),
  v(4, 1, "Vitakko vicāro, adhimokkho;"),
  v(5, 2, "Saddhā sati, hirottappaṃ;"),
];

describe("verse bank (real data)", () => {
  it("has all 1416 verses, contiguous, 2-line verses dominate, no markup, 3 translations", () => {
    expect(BANK).toHaveLength(1416);
    BANK.forEach((x, i) => {
      expect(x.n).toBe(i + 1);
      expect(x.lines.join("")).not.toMatch(/[<>]/);
      expect(x.tr.pt.length).toBeGreaterThan(2);
      expect(x.tr.en.length).toBeGreaterThan(2);
      expect(x.tr.es.length).toBeGreaterThan(2);
      expect(verseWords(x).length).toBeGreaterThan(2);
    });
    expect(new Set(BANK.map((x) => x.chapter)).size).toBe(25);
    expect(BANK.filter((x) => x.chapter === 0)).toHaveLength(7);
    expect(BANK[126]!.lines[0]).toBe("Ito paraṃ pavakkhāmi, nayamekavidhādikaṃ;");
  });

  it("parseVerseBank rejects malformed input", () => {
    for (const bad of [
      null, 5, {}, { schemaVersion: 2, verses: [{}] }, { schemaVersion: 1, verses: [] }, { schemaVersion: 1, verses: [null] },
      { schemaVersion: 1, verses: [{ n: "1", c: 0, p: ["a"], t: { pt: "", en: "", es: "" } }] },
      { schemaVersion: 1, verses: [{ n: 1, c: 0, p: [], t: { pt: "", en: "", es: "" } }] },
      { schemaVersion: 1, verses: [{ n: 1, c: 0, p: [3], t: { pt: "", en: "", es: "" } }] },
      { schemaVersion: 1, verses: [{ n: 1, c: 0, p: ["a"] }] },
      { schemaVersion: 1, verses: [{ n: 1, c: 0, p: ["a"], t: { pt: "", en: "" } }] },
    ]) expect(parseVerseBank(bad)).toBeNull();
  });
});

describe("text handling", () => {
  it("wordsOf strips punctuation, keeps diacritics; foldWord ignores them", () => {
    expect(wordsOf("Cittaṃ cetasikaṃ, rūpaṃ;  nibbānaṃ.")).toEqual(["Cittaṃ", "cetasikaṃ", "rūpaṃ", "nibbānaṃ"]);
    expect(wordsOf("   ;; ")).toEqual([]);
    expect(foldWord("Rūpaṃ")).toBe("rupam");
  });

  it("evaluateTyped: exact, tolerant (no diacritics), wrong, missing, extra", () => {
    const exp = ["cittaṃ", "cetasikaṃ", "rūpaṃ", "nibbānaṃ"];
    const exact = evaluateTyped(exp, "cittaṃ cetasikaṃ rūpaṃ nibbānaṃ");
    expect(exact).toMatchObject({ accuracy: 1, passed: true, exactAll: true, exactMatches: 4 });
    const tol = evaluateTyped(exp, "Cittam cetasikam RUPAM nibbanam");
    expect(tol).toMatchObject({ accuracy: 1, passed: true, exactAll: false, exactMatches: 0 });
    expect(tol.diffs.every((d) => d.status === "tolerant")).toBe(true);
    const wrong = evaluateTyped(exp, "cittaṃ cetasikaṃ dhammo nibbānaṃ");
    expect(wrong.diffs[2]).toMatchObject({ status: "wrong", got: "dhammo" });
    expect(wrong.accuracy).toBe(0.75);
    expect(wrong.passed).toBe(false);
    const missing = evaluateTyped(exp, "cittaṃ cetasikaṃ nibbānaṃ");
    expect(missing.diffs.map((d) => d.status)).toEqual(["exact", "exact", "missing", "exact"]);
    const extra = evaluateTyped(exp, "cittaṃ foo cetasikaṃ rūpaṃ nibbānaṃ");
    expect(extra).toMatchObject({ accuracy: 1, passed: true, exactAll: false });
    expect(evaluateTyped(exp, "")).toMatchObject({ accuracy: 0, passed: false });
    expect(evaluateTyped([], "x")).toMatchObject({ accuracy: 0, passed: false, exactAll: false });
    // typed words beyond the last expected one are ignored in the diff
    expect(evaluateTyped(["a"], "a b c").diffs).toHaveLength(1);
    // a long typed answer keeps the right pairing around one wrong word
    const long = evaluateTyped(["a", "b", "c", "d", "e"], "a b X d e");
    expect(long.diffs.map((d) => d.status)).toEqual(["exact", "exact", "wrong", "exact", "exact"]);
    // trailing leftovers are wrong/missing too
    expect(evaluateTyped(["a", "b", "c"], "a z").diffs.map((d) => d.status)).toEqual(["exact", "wrong", "missing"]);
  });

  it("passes at exactly 90 % and fails below", () => {
    const exp = Array.from({ length: 10 }, (_, i) => `w${i}`);
    const typed = (k: number) => exp.map((w, i) => (i < k ? w : "zz")).join(" ");
    expect(evaluateTyped(exp, typed(9)).passed).toBe(true);
    expect(evaluateTyped(exp, typed(8)).passed).toBe(false);
  });
});

describe("exercises", () => {
  const rng = (s: number) => mulberry32(s);

  it("every level builds for a sample of real verses and is answerable (200 seeds)", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const n = 1 + (seed * 7) % 1416;
      const verse = BANK.find((x) => x.n === n)!;
      const words = verseWords(verse);
      const m = buildExercise(BANK, n, 1, rng(seed)) as MeaningExercise;
      expect(new Set(m.optionVerseNs).size).toBe(4);
      expect(m.optionVerseNs).toContain(n);
      expect(evaluateMeaning(m, n)).toMatchObject({ passed: true, accuracy: 1 });
      expect(evaluateMeaning(m, m.optionVerseNs.find((x) => x !== n)!)).toMatchObject({ passed: false, accuracy: 0 });

      const c = buildExercise(BANK, n, 2, rng(seed)) as Cloze2Exercise;
      expect(c.hidden.length).toBeGreaterThanOrEqual(1);
      expect(c.hidden.length).toBeLessThanOrEqual(2);
      const answers = c.hidden.map((i) => words[i]!);
      answers.forEach((a) => expect(c.optionWords).toContain(a));
      expect(new Set(c.optionWords.map(foldWord)).size).toBe(c.optionWords.length);
      expect(evaluateCloze2(BANK, c, answers).passed).toBe(true);
      expect(evaluateCloze2(BANK, c, answers.map(() => "zzz")).passed).toBe(false);

      for (const level of [3, 4, 5] as const) {
        const t = buildExercise(BANK, n, level, rng(seed)) as TypedExercise;
        expect(t.shown.length + t.hidden.length).toBe(words.length);
        expect(t.hidden.length).toBeGreaterThan(0);
        const typed = t.hidden.map((i) => words[i]!).join(" ");
        expect(evaluateTypedExercise(BANK, t, typed)).toMatchObject({ passed: true, exact: true });
        expect(evaluateTypedExercise(BANK, t, "").passed).toBe(false);
      }
    }
  });

  it("level 3 hides half, level 4 shows the first line, level 5 shows only the first word", () => {
    const n = 101;
    const words = verseWords(BANK.find((x) => x.n === n)!);
    const l3 = buildExercise(BANK, n, 3, rng(1)) as TypedExercise;
    expect(l3.hidden.length).toBe(Math.ceil(words.length / 2));
    const l4 = buildExercise(BANK, n, 4, rng(1)) as TypedExercise;
    expect(l4.shown).toEqual(wordsOf(BANK[n - 1]!.lines[0]!).map((_, i) => i));
    const l5 = buildExercise(BANK, n, 5, rng(1)) as TypedExercise;
    expect(l5.shown).toEqual([0]);
  });

  it("small banks: level 1 falls back to other chapters; level 2 copes with short words", () => {
    const bank = mini();
    const m = buildExercise(bank, 5, 1, rng(3)) as MeaningExercise; // chapter 2 has no siblings
    expect(m.optionVerseNs).toHaveLength(4);
    const tiny: VerseItem[] = [
      { n: 1, chapter: 0, lines: ["a b"], tr: { pt: "p", en: "e", es: "s" } },
      { n: 2, chapter: 0, lines: ["c d"], tr: { pt: "p", en: "e", es: "s" } },
    ];
    const c = buildExercise(tiny, 1, 2, rng(2)) as Cloze2Exercise;
    expect(c.hidden).toEqual([0, 1]);
    const one: VerseItem[] = [{ n: 1, chapter: 0, lines: ["alpha b"], tr: { pt: "p", en: "e", es: "s" } }];
    expect((buildExercise(one, 1, 2, rng(2)) as Cloze2Exercise).hidden).toEqual([0, 1]);
  });

  it("exerciseLevelFor climbs with the verse level and caps at 5", () => {
    expect(exerciseLevelFor(undefined)).toBe(1);
    const st = (level: number): VerseState => ({ level, intervalDays: 0, dueAt: 0, lapses: 0, attempts: 0, correct: 0, lastAt: 0 });
    expect([0, 1, 2, 3, 4, 5].map((l) => exerciseLevelFor(st(l)))).toEqual([1, 2, 3, 4, 5, 5]);
  });
});

describe("scheduling and ladder", () => {
  const ok = { passed: true, accuracy: 1, exact: true } as const;
  const bad = { passed: false, accuracy: 0.2, exact: false } as const;
  const close = { passed: false, accuracy: 0.8, exact: false } as const;

  it("a clean path L1→L5 takes at least 14 days and then counts as mastered", () => {
    let s = applyVerseOutcome(undefined, 1, ok, T0);
    expect(s).toMatchObject({ level: 1, intervalDays: 0, correct: 1, attempts: 1 });
    expect(isDue(s, T0 + 5 * 60_000)).toBe(false);
    expect(isDue(s, T0 + 11 * 60_000)).toBe(true);
    s = applyVerseOutcome(s, 2, ok, T0 + 11 * 60_000);
    expect(s.intervalDays).toBe(LADDER_DAYS[2]);
    s = applyVerseOutcome(s, 3, ok, T0 + DAY);
    s = applyVerseOutcome(s, 4, ok, T0 + 4 * DAY);
    expect(s.intervalDays).toBe(7);
    s = applyVerseOutcome(s, 5, ok, T0 + 11 * DAY);
    expect(s).toMatchObject({ level: 5, intervalDays: 14 });
    expect(isMastered(s)).toBe(true);
    const again = applyVerseOutcome(s, 5, ok, T0 + 25 * DAY);
    expect(again.intervalDays).toBe(31);
    let big = again;
    for (let i = 0; i < 10; i++) big = applyVerseOutcome(big, 5, ok, T0 + (30 + i) * DAY);
    expect(big.intervalDays).toBe(180);
    expect(isMastered(undefined)).toBe(false);
    expect(isDue(undefined, T0)).toBe(false);
  });

  it("a fail below exercise 3 keeps the level; from 3 up it drops one; a near-miss neither drops nor lapses", () => {
    const base: VerseState = { level: 4, intervalDays: 7, dueAt: 0, lapses: 0, attempts: 4, correct: 4, lastAt: 0 };
    expect(applyVerseOutcome(base, 5, bad, T0)).toMatchObject({ level: 3, lapses: 1, intervalDays: 0 });
    expect(applyVerseOutcome(base, 5, close, T0)).toMatchObject({ level: 4, lapses: 0 });
    expect(applyVerseOutcome({ ...base, level: 1 }, 2, bad, T0)).toMatchObject({ level: 1, lapses: 1 });
    expect(applyVerseOutcome({ ...base, level: 0 }, 3, bad, T0).level).toBe(0);
    expect(applyVerseOutcome(undefined, 1, bad, T0)).toMatchObject({ level: 0, attempts: 1, correct: 0 });
    // re-passing a lower exercise never lowers the reached level
    expect(applyVerseOutcome(base, 2, ok, T0).level).toBe(4);
  });
});

describe("xp, levels, combo", () => {
  it("player level curve is monotone and consistent", () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(100);
    expect(playerLevel(0)).toEqual({ level: 1, intoLevel: 0, toNext: 100 });
    expect(playerLevel(99).level).toBe(1);
    expect(playerLevel(100).level).toBe(2);
    expect(playerLevel(1_000_000).level).toBeGreaterThan(100);
    let prev = 0;
    for (let x = 0; x < 5000; x += 37) {
      const l = playerLevel(x).level;
      expect(l).toBeGreaterThanOrEqual(prev);
      prev = l;
    }
  });

  it("combo multiplier caps at ×2; xp scales with level, accuracy, exactness, combo; fails give 0", () => {
    expect(comboMultiplier(0)).toBe(1);
    expect(comboMultiplier(5)).toBe(1.5);
    expect(comboMultiplier(99)).toBe(2);
    const ok = { passed: true, accuracy: 1, exact: true } as const;
    expect(computeXp(1, ok, 0)).toBe(8);
    expect(computeXp(5, ok, 0)).toBe(60); // ×1.2 exact bonus (typed exercises only)
    expect(computeXp(2, ok, 0)).toBe(12); // no exact bonus below level 3
    expect(computeXp(5, { passed: true, accuracy: 0.9, exact: false }, 0)).toBe(45);
    expect(computeXp(3, ok, 10)).toBe(Math.round(20 * 1.2 * 2));
    expect(computeXp(3, { passed: false, accuracy: 0.5, exact: false }, 3)).toBe(0);
  });
});

describe("recordVerseAnswer: daily goal, streak, badges, level-up", () => {
  const ok = { passed: true, accuracy: 1, exact: true } as const;
  const bad = { passed: false, accuracy: 0, exact: false } as const;

  it("first answer starts a streak, counts a new verse, grants a badge, and returns xp", () => {
    const out = recordVerseAnswer(BANK, createEmptyVerseQuest(T0), 1, 1, ok, 0, T0);
    expect(out.progress.streakDays).toBe(1);
    expect(out.progress.daily).toMatchObject({ practiced: 1, newStarted: 1, goalMet: false });
    expect(out.progress.xp).toBe(8);
    expect(out.newBadges).toContain("first_verse");
    expect(out.newCombo).toBe(1);
    expect(out.progress.totalAnswers).toBe(1);
    expect(out.progress.totalCorrect).toBe(1);
    // a second answer the same day does not touch the streak and a repeat verse is not "new"
    const out2 = recordVerseAnswer(BANK, out.progress, 1, 2, bad, 5, T0 + 60_000);
    expect(out2.progress.streakDays).toBe(1);
    expect(out2.progress.daily.newStarted).toBe(1);
    expect(out2.newCombo).toBe(0);
    expect(out2.xpGained).toBe(0);
    expect(out2.newBadges).toEqual([]);
  });

  it("goal reached → +50 xp once; consecutive days extend the streak, a gap resets it; new day resets daily", () => {
    let p = { ...createEmptyVerseQuest(T0), goal: 2 };
    let out = recordVerseAnswer(BANK, p, 1, 1, ok, 0, T0);
    expect(out.goalJustMet).toBe(false);
    out = recordVerseAnswer(BANK, out.progress, 2, 1, ok, 1, T0 + 1000);
    expect(out.goalJustMet).toBe(true);
    expect(out.xpGained).toBe(Math.round(8 * 1.1) + 50);
    expect(out.progress.daily.goalMet).toBe(true);
    const third = recordVerseAnswer(BANK, out.progress, 3, 1, ok, 2, T0 + 2000);
    expect(third.goalJustMet).toBe(false);
    p = third.progress;
    const next = recordVerseAnswer(BANK, p, 4, 1, ok, 0, T0 + DAY);
    expect(next.progress.streakDays).toBe(2);
    expect(next.progress.daily).toMatchObject({ practiced: 1, newStarted: 1, goalMet: false });
    const gap = recordVerseAnswer(BANK, next.progress, 5, 1, ok, 0, T0 + 5 * DAY);
    expect(gap.progress.streakDays).toBe(1);
    expect(gap.progress.bestStreakDays).toBe(2);
  });

  it("reports level-ups", () => {
    const p = { ...createEmptyVerseQuest(T0), xp: 95 };
    const out = recordVerseAnswer(BANK, p, 1, 1, ok, 0, T0);
    expect(out.leveledUp).toBe(true);
    expect(recordVerseAnswer(BANK, createEmptyVerseQuest(T0), 1, 1, bad, 0, T0).leveledUp).toBe(false);
  });
});

describe("chapters, badges, bosses", () => {
  const mastered: VerseState = { level: 5, intervalDays: 14, dueAt: T0 + DAY, lapses: 0, attempts: 5, correct: 5, lastAt: T0 };
  const lvl3: VerseState = { ...mastered, level: 3, intervalDays: 3 };
  const withVerses = (map: Record<string, VerseState>) => ({ ...createEmptyVerseQuest(T0), verses: map });

  it("stars: none → ★ (half at exercise 3+) → ★★ (all) → ★★★ (all mastered)", () => {
    const bank = mini();
    expect(chapterStatus(bank, withVerses({}), 1)).toMatchObject({ stars: 0, total: 4, started: 0 });
    expect(chapterStatus(bank, withVerses({ "1": lvl3, "2": lvl3 }), 1).stars).toBe(1);
    expect(chapterStatus(bank, withVerses({ "1": lvl3, "2": lvl3, "3": lvl3, "4": lvl3 }), 1).stars).toBe(2);
    expect(chapterStatus(bank, withVerses({ "1": mastered, "2": mastered, "3": mastered, "4": mastered }), 1).stars).toBe(3);
    expect(chapterStatus(bank, withVerses({}), 99)).toMatchObject({ total: 0, stars: 0 });
    expect(isBossUnlocked(bank, withVerses({ "1": lvl3, "2": lvl3 }), 1)).toBe(true);
    expect(isBossUnlocked(bank, withVerses({}), 1)).toBe(false);
  });

  it("badge rules fire at their thresholds; chapter badge needs every verse mastered; each badge only once", () => {
    const bank = mini();
    const all = withVerses(Object.fromEntries(bank.map((b) => [String(b.n), mastered])));
    const got = newlyEarnedBadges(bank, all);
    expect(got).toEqual(expect.arrayContaining(["first_verse", "chapter_1", "chapter_2", "mastered_all"]));
    expect(newlyEarnedBadges(bank, { ...all, badges: got })).toEqual([]);
    const rule = (id: string) => BADGE_RULES.find((r) => r.id === id)!.test;
    const many = (n: number) => withVerses(Object.fromEntries(Array.from({ length: n }, (_, i) => [String(i + 1), mastered])));
    expect([rule("mastered_10")(many(9), bank), rule("mastered_10")(many(10), bank)]).toEqual([false, true]);
    expect(rule("mastered_100")(many(100), bank)).toBe(true);
    expect(rule("mastered_500")(many(500), bank)).toBe(true);
    expect(rule("mastered_all")(many(1), [])).toBe(false);
    const p = { ...createEmptyVerseQuest(T0), bestStreakDays: 100, bestCombo: 10, bossWins: [1, 2] };
    for (const id of ["streak_7", "streak_30", "streak_100", "combo_10", "boss_first", "boss_all"]) expect(rule(id)(p, bank)).toBe(true);
    expect(rule("boss_all")(p, [])).toBe(false);
    expect(rule("boss_all")({ ...p, bossWins: [1] }, bank)).toBe(false);
    expect(masteredCount(all)).toBe(5);
  });

  it("boss: needs learned verses, alternates exercises 4/5, wins at ≥80 %, XP only boosted on first win", () => {
    const bank = Array.from({ length: 14 }, (_, i) => v(i + 1, 1, `Verso${i} alpha beta;`));
    const learned = withVerses(Object.fromEntries(bank.map((b) => [String(b.n), lvl3])));
    const s = buildBossSession(bank, learned, 1, mulberry32(4));
    expect(s).toHaveLength(BOSS_SIZE);
    expect(s.map((x) => x.level)).toEqual([4, 5, 4, 5, 4, 5, 4, 5, 4, 5]);
    expect(new Set(s.map((x) => x.verseN)).size).toBe(BOSS_SIZE);
    expect(buildBossSession(bank, withVerses({}), 1, mulberry32(4))).toEqual([]);
    expect(bossVictory(8, 10)).toBe(true);
    expect(bossVictory(7, 10)).toBe(false);
    expect(bossVictory(0, 0)).toBe(false);
    const lost = recordBossResult(bank, learned, 1, 3, 10);
    expect(lost).toMatchObject({ won: false, newBadges: [] });
    expect(lost.progress).toBe(learned);
    const won = recordBossResult(bank, learned, 1, 9, 10);
    expect(won.won).toBe(true);
    expect(won.progress.xp).toBe(200);
    expect(won.progress.bossWins).toEqual([1]);
    expect(won.newBadges).toContain("boss_first");
    const again = recordBossResult(bank, won.progress, 1, 10, 10);
    expect(again.progress.xp).toBe(250);
    expect(again.progress.bossWins).toEqual([1]);
    expect(again.newBadges).toEqual([]);
  });
});

describe("daily session builder", () => {
  const due = (level: number, ago: number): VerseState => ({ level, intervalDays: 1, dueAt: T0 - ago, lapses: 0, attempts: 1, correct: 1, lastAt: T0 - ago });

  it("a brand-new learner gets new verses in text order up to the daily goal", () => {
    const s = buildDailySession(BANK, createEmptyVerseQuest(T0), T0);
    expect(s).toHaveLength(DEFAULT_DAILY_GOAL);
    expect(s.map((x) => x.verseN)).toEqual(Array.from({ length: DEFAULT_DAILY_GOAL }, (_, i) => i + 1));
    expect(s.every((x) => x.level === 1)).toBe(true);
  });

  it("due reviews come first, most overdue first, interleaved across chapters, at the next exercise level", () => {
    const bank = mini();
    const p = { ...createEmptyVerseQuest(T0), goal: 0 === 1 ? 1 : 1, verses: { "1": due(1, 5000), "2": due(2, 9000), "3": due(2, 1000), "5": due(4, 100) } };
    const s = buildDailySession(bank, p, T0, { size: 10, newLimit: 0 });
    expect(s.map((x) => x.verseN)).toEqual([2, 5, 1, 3]); // ch1: 2,1,3 (by overdue) round-robin with ch2: 5
    expect(s.map((x) => x.level)).toEqual([3, 5, 2, 3]);
    expect(isDue(p.verses["1"], T0)).toBe(true);
  });

  it("not-yet-due verses are skipped; the new-verse allowance shrinks as new verses are started; chapter filter works", () => {
    const bank = mini();
    const future: VerseState = { ...due(1, 0), dueAt: T0 + DAY };
    const p = { ...createEmptyVerseQuest(T0), goal: 3, verses: { "1": future } };
    const s = buildDailySession(bank, p, T0, { size: 10 });
    expect(s.map((x) => x.verseN)).toEqual([2, 3, 4]); // verse 1 not due and not new; 3 new allowed (goal)
    const started = { ...p, daily: { ...p.daily, newStarted: 2 } };
    expect(buildDailySession(bank, started, T0, { size: 10 }).map((x) => x.verseN)).toEqual([2]);
    expect(buildDailySession(bank, p, T0, { size: 10, chapter: 2 }).map((x) => x.verseN)).toEqual([5]);
    expect(buildDailySession(bank, p, T0, { size: 1 })).toHaveLength(1);
    // yesterday's counters do not limit today
    const stale = { ...p, daily: { ...p.daily, day: "2000-01-01", newStarted: 99 } };
    expect(buildDailySession(bank, stale, T0, { size: 10 }).length).toBe(3);
  });
});

describe("persistence helpers", () => {
  it("sanitize: garbage → empty; clamps and drops invalid entries", () => {
    expect(sanitizeVerseQuest(null, T0)).toEqual(createEmptyVerseQuest(T0));
    expect(sanitizeVerseQuest("x", T0)).toEqual(createEmptyVerseQuest(T0));
    const s = sanitizeVerseQuest(
      {
        xp: 12.9, streakDays: 3, bestStreakDays: 1, lastDay: "2026-01-09T99999", goal: 0,
        daily: { day: "2026-01-10", practiced: 4, newStarted: -2, xp: "x", goalMet: true },
        verses: {
          "5": { level: 99, intervalDays: 9999, dueAt: 5, lapses: 1, attempts: 2, correct: 9, lastAt: 7 },
          abc: { level: 1 }, "6": null, "7": 3, "99999": { level: 1 },
        },
        badges: ["a", "a", 5, "x".repeat(99)], bossWins: [3, 3, 200, "z"], bestCombo: 4, totalAnswers: 5, totalCorrect: 50,
      },
      T0
    );
    expect(s.xp).toBe(12);
    expect(s.bestStreakDays).toBe(3);
    expect(s.lastDay).toBe("2026-01-09");
    expect(s.goal).toBe(DEFAULT_DAILY_GOAL);
    expect(s.daily).toMatchObject({ practiced: 4, newStarted: 0, xp: 0, goalMet: true });
    expect(Object.keys(s.verses)).toEqual(["5"]);
    expect(s.verses["5"]).toMatchObject({ level: 5, intervalDays: 180, correct: 2 });
    expect(s.badges).toEqual(["a", "x".repeat(40)]);
    expect(s.bossWins).toEqual([3, 99, 0]);
    expect(s.totalCorrect).toBe(5);
    expect(sanitizeVerseQuest({ goal: 7 }, T0).goal).toBe(7);
    // missing optional blocks fall back to defaults
    const bare = sanitizeVerseQuest({ lastDay: 5, badges: "no", bossWins: 1, verses: 3, daily: 4 }, T0);
    expect(bare).toEqual(createEmptyVerseQuest(T0));
  });

  it("merge: counters grow, unions union, the newer side keeps streak/daily, per-verse latest practice wins", () => {
    const st = (level: number, lastAt: number): VerseState => ({ level, intervalDays: 1, dueAt: 0, lapses: 0, attempts: 1, correct: 1, lastAt });
    const a = { ...createEmptyVerseQuest(T0), xp: 100, streakDays: 3, bestStreakDays: 3, badges: ["x"], bossWins: [1], bestCombo: 2, totalAnswers: 5, totalCorrect: 3, verses: { "1": st(2, 10), "2": st(1, 50) } };
    const b = { ...createEmptyVerseQuest(T0), xp: 300, streakDays: 1, bestStreakDays: 9, badges: ["y"], bossWins: [2], bestCombo: 7, totalAnswers: 4, totalCorrect: 4, verses: { "1": st(4, 20), "3": st(5, 5) } };
    const m = mergeVerseQuest(a, b);
    expect(m).toMatchObject({ xp: 300, streakDays: 3, bestStreakDays: 9, bestCombo: 7, totalAnswers: 5, totalCorrect: 4 });
    expect(m.badges.sort()).toEqual(["x", "y"]);
    expect(m.bossWins.sort()).toEqual([1, 2]);
    expect(m.verses["1"]!.level).toBe(4);
    expect(m.verses["2"]!.level).toBe(1);
    expect(m.verses["3"]!.level).toBe(5);
    expect(mergeVerseQuest(b, a).verses["1"]!.level).toBe(4);
    expect(mergeVerseQuest(a, { ...b, verses: { "1": st(4, 5) } }).verses["1"]!.level).toBe(2);
  });
});
