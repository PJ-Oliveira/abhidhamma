import { describe, expect, it } from "vitest";
import { createEmptyAvataraProgress } from "../../src/abhidhammavatara/storage.js";
import {
  applyCardReview,
  computeChapterStudySummary,
  computeGlobalStudySummary,
  getDueAvataraCards,
  isCardMastered,
  scheduleAvataraCard,
  toggleUnitRead,
  upsertExegeticalNote,
} from "../../src/abhidhammavatara/study-engine.js";
import {
  computeModeSummary,
  evaluateCodanaArena,
  evaluateEkavidhadiMatrix,
  evaluateGathaForge,
  evaluateLakkhanaUpama,
  recordGameAttempt,
  recordGameSessionSummary,
  selectGameQueue,
} from "../../src/abhidhammavatara/game-engine.js";
import type {
  AvataraDataset,
  CodanaArenaChallenge,
  EkavidhadiMatrixChallenge,
  GathaForgeChallenge,
  LakkhanaUpamaChallenge,
} from "../../src/abhidhammavatara/types.js";

const LOC = (s: string) => ({ pt: s, en: s, es: s });

const SAMPLE_GATHA: GathaForgeChallenge = {
  id: "gf_ch01_1",
  chapter: 1,
  paliGatha: "Cittaṃ cetasikaṃ rūpaṃ nibbānanti",
  maskedGatha: "___[1]___ ___[2]___ rūpaṃ nibbānanti",
  missingTokens: ["Cittaṃ", "cetasikaṃ"],
  tokenOptions: ["Cittaṃ", "cetasikaṃ", "rūpaṃ", "vipāko"],
  translation: LOC("Consciousness, mental factors, matter, Nibbāna"),
  tikaPrompt: LOC("Pick the matching gloss"),
  tikaOptions: [LOC("Wrong A"), LOC("Correct Ṭīkā gloss"), LOC("Wrong B")],
  correctTikaIndex: 1,
  explanation: LOC("Fourfold opening"),
  mulaSegId: 21,
  tikaSegId: 836,
};

const SAMPLE_MATRIX: EkavidhadiMatrixChallenge = {
  id: "mx_ch04_1",
  chapter: 4,
  foldLabel: LOC("14-Fold"),
  prompt: LOC("What is the 14-fold method?"),
  paliContext: "Kiccavasena catuddasavidhaṃ",
  options: [LOC("14 functions"), LOC("14 cetasikas")],
  correctIndex: 0,
  explanation: LOC("Paṭisandhi through cuti"),
  numericalFormula: "14 kicca",
  mulaSegId: 378,
};

const SAMPLE_CODANA: CodanaArenaChallenge = {
  id: "cd_ch11_1",
  chapter: 11,
  debateTitle: LOC("Reality of Nibbāna"),
  opponentThesis: LOC("Nibbāna is mere absence"),
  paliObjection: "Nibbānaṃ nāma natthi",
  fallacyDiagnosisOptions: [LOC("Reduces unconditioned object to non-entity"), LOC("Wrong diagnosis")],
  correctFallacyIndex: 0,
  refutationOptions: [LOC("Wrong refutation"), LOC("Nibbāna is real unconditioned sabhāvadhamma")],
  correctRefutationIndex: 1,
  tikaAuthority: LOC("Vikāsinī Ch. 11"),
  mulaSegId: 1765,
  tikaSegId: 1800,
};

const SAMPLE_LAKKHANA: LakkhanaUpamaChallenge = {
  id: "lu_ch08_1",
  chapter: 8,
  variant: "simile",
  clueLabel: LOC("Simile"),
  clueText: LOC("Spider at center of web"),
  paliClue: "Makkaṭako jālamajjhe",
  options: [LOC("Five-door vīthi"), LOC("Arūpa jhāna")],
  correctIndex: 0,
  explanation: LOC("Spider simile"),
  mulaSegId: 1095,
};

function buildSampleDataset(): AvataraDataset {
  return {
    schemaVersion: 1,
    generatedAt: "2026-01-01T00:00:00Z",
    acts: [
      {
        id: "act1_citta_matrix",
        order: 1,
        chapterStart: 1,
        chapterEnd: 9,
        paliTitle: "Act 1",
        title: LOC("Act 1"),
        description: LOC("Act 1"),
      },
    ],
    chapters: [
      {
        chapter: 1,
        act: "act1_citta_matrix",
        paliTitle: "1. Paṭhamo",
        paliSubhead: "Cittaniddeso",
        title: LOC("Ch 1"),
        focus: LOC("Focus 1"),
        verseRange: "vv. 8–66",
        mulaSegStart: 18,
        mulaSegEnd: 184,
        puranaSegStart: 3,
        puranaSegEnd: 81,
        abhinavaSegStart: 834,
        abhinavaSegEnd: 1130,
        keyFeatures: [],
      },
    ],
    units: [
      {
        id: "u_ch01_1",
        chapter: 1,
        order: 1,
        title: LOC("U1"),
        paliHeading: "Citta §21",
        summary: LOC("Summary"),
        mulaExcerpt: { segId: 21, layer: "mula", rend: "gatha", pali: "Cittaṃ", text: LOC("Mind") },
        exegeticalBridge: LOC("Bridge"),
      },
    ],
    cards: [
      {
        id: "srs_ch01_1",
        chapter: 1,
        unitId: "u_ch01_1",
        dimension: "mula_gatha",
        paliTerm: "Citta",
        prompt: LOC("Prompt 1"),
        answer: LOC("Answer 1"),
        mulaAnchor: "Cittaṃ",
        sourceSegIds: { mula: 21 },
      },
      {
        id: "srs_ch01_2",
        chapter: 1,
        unitId: "u_ch01_1",
        dimension: "tika_bridge",
        paliTerm: "Ṭīkā",
        prompt: LOC("Prompt 2"),
        answer: LOC("Answer 2"),
        mulaAnchor: "Vicitta",
        sourceSegIds: { mula: 24, abhinava: 836 },
      },
    ],
    games: {
      gathaForge: [SAMPLE_GATHA],
      ekavidhadiMatrix: [SAMPLE_MATRIX],
      codanaArena: [SAMPLE_CODANA],
      lakkhanaUpama: [SAMPLE_LAKKHANA],
    },
  };
}

describe("Abhidhammāvatāra Study Engine", () => {
  it("schedules cards on the shared ladder across ratings, lapses, and mastery threshold", () => {
    const t0 = new Date("2026-12-10T10:00:00").getTime();
    const s1 = scheduleAvataraCard(undefined, "c1", 3, t0);
    expect(s1.phase).toBe("review");
    expect(s1.level).toBe(4);
    expect(s1.intervalDays).toBe(7);
    expect(isCardMastered(s1)).toBe(false);

    const s2 = scheduleAvataraCard(s1, "c1", 4, t0 + 86_400_000);
    expect(s2.level).toBe(5);
    expect(s2.intervalDays).toBe(14);
    expect(isCardMastered(s2)).toBe(true);

    const lapsed = scheduleAvataraCard(s2, "c1", 1, t0 + 2 * 86_400_000);
    expect(lapsed.phase).toBe("relearning");
    expect(lapsed.lapses).toBe(1);
    expect(lapsed.level).toBe(4);
    expect(isCardMastered(lapsed)).toBe(false);
  });

  it("maps hard, good, and again ratings to their ladder steps", () => {
    const t0 = new Date("2026-12-10T10:00:00").getTime();
    const hard = scheduleAvataraCard(undefined, "c2", 2, t0);
    expect(hard.level).toBe(2);
    expect(hard.intervalDays).toBe(1);
    expect(hard.phase).toBe("review");

    const again = scheduleAvataraCard(undefined, "c3", 1, t0);
    expect(again.phase).toBe("learning");
    expect(again.level).toBe(0);
    expect(again.intervalDays).toBe(0);
    expect(again.dueAt).toBe(t0 + 10 * 60_000);
    expect(again.lapses).toBe(1);
    expect(again.lastReviewAt).toBe(t0);
    expect(again.easeFactor).toBe(2.5);

    const relapsedLearning = scheduleAvataraCard(again, "c3", 1, t0 + 60_000);
    expect(relapsedLearning.phase).toBe("learning");
    expect(relapsedLearning.lapses).toBe(2);
  });

  it("tracks streak rollover, unit reading, notes, due queue, and chapter summaries", () => {
    const dataset = buildSampleDataset();
    const day1 = new Date("2026-12-10T12:00:00").getTime();
    const day2 = new Date("2026-12-11T12:00:00").getTime();

    let prog = createEmptyAvataraProgress(day1);
    prog = toggleUnitRead(prog, "u_ch01_1", day1);
    prog = upsertExegeticalNote(prog, "u_ch01_1", "Key Vikāsinī gloss", day1);
    prog = applyCardReview(prog, "srs_ch01_1", 4, day1);
    expect(prog.studyStats.streakDays).toBe(1);

    prog = applyCardReview(prog, "srs_ch01_1", 4, day2);
    expect(prog.studyStats.streakDays).toBe(2);

    const dueNow = getDueAvataraCards(dataset, prog, { chapter: 1 }, day2 + 1000);
    expect(dueNow.map((c) => c.id)).toEqual(["srs_ch01_2"]);

    const chSummary = computeChapterStudySummary(dataset, prog, 1, day2 + 1000);
    expect(chSummary.readUnits).toBe(1);
    expect(chSummary.masteredCards).toBe(1);
    expect(chSummary.noteCount).toBe(1);
    expect(chSummary.dueCards).toBe(1);

    const globalSummary = computeGlobalStudySummary(dataset, prog, day2 + 1000);
    expect(globalSummary.totalReviews).toBe(2);
    expect(globalSummary.streakDays).toBe(2);

    // Clearing note removes it cleanly
    prog = upsertExegeticalNote(prog, "u_ch01_1", "   ", day2 + 2000);
    expect(prog.notes["u_ch01_1"]).toBeUndefined();
  });
});

describe("Abhidhammāvatāra Game Engine (4 Bespoke Modes)", () => {
  it("evaluates Gāthā Forge, Ekavidhādi Matrix, Codanā Arena, and Lakkhaṇa & Upamā accurately", () => {
    expect(evaluateGathaForge(SAMPLE_GATHA, ["Cittaṃ", "cetasikaṃ"], 1).isCorrect).toBe(true);
    const partialGatha = evaluateGathaForge(SAMPLE_GATHA, ["Cittaṃ", "cetasikaṃ"], 0);
    expect(partialGatha.isCorrect).toBe(false);
    expect(partialGatha.partialCorrect).toBe(true);
    expect(partialGatha.baseScore).toBeGreaterThan(0);

    expect(evaluateEkavidhadiMatrix(SAMPLE_MATRIX, 0).isCorrect).toBe(true);
    expect(evaluateEkavidhadiMatrix(SAMPLE_MATRIX, 1).isCorrect).toBe(false);

    expect(evaluateCodanaArena(SAMPLE_CODANA, 0, 1).isCorrect).toBe(true);
    const partialCodana = evaluateCodanaArena(SAMPLE_CODANA, 0, 0);
    expect(partialCodana.partialCorrect).toBe(true);
    expect(partialCodana.details.fallacyCorrect).toBe(true);
    expect(partialCodana.details.refutationCorrect).toBe(false);

    expect(evaluateLakkhanaUpama(SAMPLE_LAKKHANA, 0).isCorrect).toBe(true);
  });

  it("prioritizes missed challenges in queue, computes streak bonuses, and tracks sessions", () => {
    const dataset = buildSampleDataset();
    let prog = createEmptyAvataraProgress(1000);

    // Miss once -> enters missedQueue
    const miss = recordGameAttempt(prog, {
      challengeId: "mx_ch04_1",
      mode: "ekavidhadi_matrix",
      chapter: 4,
      isCorrect: false,
      baseScore: 0,
      now: 1100,
    });
    prog = miss.progress;
    expect(prog.game.missedQueue).toContain("mx_ch04_1");
    expect(miss.newStreak).toBe(0);

    // Queue should surface missed item first
    const pool = [
      { id: "mx_other", chapter: 4 },
      { id: "mx_ch04_1", chapter: 4 },
    ];
    const queue = selectGameQueue(pool, prog.game, 4, 2);
    expect(queue[0]?.id).toBe("mx_ch04_1");

    // Two consecutive hits -> streak bonus + mastered + removed from missedQueue
    const hit1 = recordGameAttempt(prog, {
      challengeId: "mx_ch04_1",
      mode: "ekavidhadi_matrix",
      chapter: 4,
      isCorrect: true,
      baseScore: 110,
      now: 1200,
    });
    const hit2 = recordGameAttempt(hit1.progress, {
      challengeId: "mx_ch04_1",
      mode: "ekavidhadi_matrix",
      chapter: 4,
      isCorrect: true,
      baseScore: 110,
      now: 1300,
    });
    prog = hit2.progress;
    expect(hit2.newStreak).toBe(2);
    expect(hit2.awardedScore).toBe(125);
    expect(prog.game.records["mx_ch04_1"]?.mastered).toBe(true);
    expect(prog.game.missedQueue).not.toContain("mx_ch04_1");

    prog = recordGameSessionSummary(
      prog,
      { mode: "ekavidhadi_matrix", chapterFilter: 4, score: 235, correct: 2, total: 3 },
      1400
    );
    expect(prog.game.recentSessions).toHaveLength(1);

    const overview = computeModeSummary(dataset, prog, "ekavidhadi_matrix");
    expect(overview.masteredChallenges).toBe(1);
    expect(overview.bestStreak).toBe(2);
    expect(overview.accuracyPct).toBe(67);
  });
});
