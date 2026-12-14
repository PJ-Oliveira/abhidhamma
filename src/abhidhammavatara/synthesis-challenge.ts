import {
  CITTA_TILES_89,
  getCascadeFilterOptions,
  PARAMATTHA_TILE_MAP,
  PARAMATTHA_TILES_170,
  type FilterOptionItem,
} from "./synthesis-catalog.js";
import { CETASIKA_TILES_52 } from "./synthesis-catalog-dhammas.js";
import { evaluateEdgeCompatibility, oppositeEdge } from "./synthesis-engine.js";
import {
  CHALLENGE_KINDS,
  type ChallengeKindId,
  type ChallengeStats,
  type CittaCombinatorialProfile,
  type EdgeCompatibilityVerdict,
  type ParamatthaCategoryId,
  type ParamatthaTileSpec,
  type TileEdgeSide,
} from "./synthesis-types.js";
import type { AvataraLang } from "./types.js";

/**
 * Challenge mode for the Abhidhammic Synthesis feature.
 * Every question and every answer key is derived from the same combinatorial engine
 * (`evaluateEdgeCompatibility`) that judges the free canvas, so the quiz can never
 * disagree with the doctrine encoded there.
 */

export type Rng = () => number;

/** Deterministic PRNG (mulberry32) so challenges are reproducible in tests. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(arr: readonly T[], rng: Rng): T {
  return arr[Math.floor(rng() * arr.length)]!;
}

function shuffle<T>(arr: readonly T[], rng: Rng): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

// ── Challenge 1: which mental factors can co-arise with this consciousness? ──

export const CONCOMITANCE_OPTION_COUNT = 8;

export interface ConcomitanceChallenge {
  readonly kind: "concomitance";
  readonly cittaId: string;
  readonly optionIds: readonly string[];
  readonly validIds: readonly string[];
}

export interface ConcomitanceOptionResult {
  readonly id: string;
  readonly selected: boolean;
  readonly valid: boolean;
  readonly correct: boolean;
  readonly verdict: EdgeCompatibilityVerdict;
}

export interface ConcomitanceResult {
  readonly perfect: boolean;
  readonly correctCount: number;
  readonly total: number;
  readonly score: number;
  readonly options: readonly ConcomitanceOptionResult[];
}

export function generateConcomitanceChallenge(rng: Rng = Math.random): ConcomitanceChallenge {
  const citta = pick(CITTA_TILES_89, rng);
  // CITTA_TILES_89 holds citta profiles only
  const allowed = (citta.profile as CittaCombinatorialProfile).allowedCetasikaIds.filter((id) =>
    PARAMATTHA_TILE_MAP.has(id)
  );
  const allowedSet = new Set(allowed);
  const invalidPool = CETASIKA_TILES_52.map((t) => t.id).filter((id) => !allowedSet.has(id));

  let nValid = Math.min(allowed.length, 3 + Math.floor(rng() * 2)); // 3–4 valid
  const nInvalid = Math.min(invalidPool.length, CONCOMITANCE_OPTION_COUNT - nValid);
  nValid = Math.min(allowed.length, CONCOMITANCE_OPTION_COUNT - nInvalid);

  const validIds = shuffle(allowed, rng).slice(0, nValid);
  const invalidIds = shuffle(invalidPool, rng).slice(0, nInvalid);
  return {
    kind: "concomitance",
    cittaId: citta.id,
    optionIds: shuffle([...validIds, ...invalidIds], rng),
    validIds,
  };
}

export function evaluateConcomitance(
  challenge: ConcomitanceChallenge,
  selectedIds: readonly string[]
): ConcomitanceResult {
  const citta = PARAMATTHA_TILE_MAP.get(challenge.cittaId)!;
  const valid = new Set(challenge.validIds);
  const selected = new Set(selectedIds);
  const options = challenge.optionIds.map((id): ConcomitanceOptionResult => {
    const tile = PARAMATTHA_TILE_MAP.get(id)!;
    const isValid = valid.has(id);
    return {
      id,
      selected: selected.has(id),
      valid: isValid,
      correct: selected.has(id) === isValid,
      verdict: evaluateEdgeCompatibility(tile, "left", citta, "right"),
    };
  });
  const total = options.length;
  const correctCount = options.filter((o) => o.correct).length;
  const perfect = correctCount === total;
  // wrong picks cancel right ones; never negative
  const score = Math.max(0, Math.round((100 * (2 * correctCount - total)) / total));
  return { perfect, correctCount, total, score, options };
}

// ── Challenge 2: do these two touching borders form a valid bond? ───────────

export interface PairChallenge {
  readonly kind: "pair";
  readonly movingId: string;
  readonly movingSide: TileEdgeSide;
  readonly anchorId: string;
  readonly anchorSide: TileEdgeSide;
  readonly verdict: EdgeCompatibilityVerdict;
}

export interface PairResult {
  readonly correct: boolean;
  readonly score: number;
  readonly verdict: EdgeCompatibilityVerdict;
}

export const PAIR_CORRECT_SCORE = 60;

const BY_KIND = (kind: ParamatthaTileSpec["profile"]["kind"]): readonly ParamatthaTileSpec[] =>
  PARAMATTHA_TILES_170.filter((t) => t.profile.kind === kind);
const CITTAS = BY_KIND("citta");
const CETASIKAS = BY_KIND("cetasika");
const RUPAS = BY_KIND("rupa");
const SIDES: readonly TileEdgeSide[] = ["top", "right", "bottom", "left"];

type PairScenario = readonly [readonly ParamatthaTileSpec[], readonly ParamatthaTileSpec[]];
/** Scenarios from which valid bonds can arise… */
const VALID_SCENARIOS: readonly PairScenario[] = [
  [CITTAS, CETASIKAS],
  [CETASIKAS, CETASIKAS],
  [RUPAS, RUPAS],
];
/** …plus the boundary laws (Nibbāna, nāma × rūpa) that can only ever be refused. */
const ANY_SCENARIOS: readonly PairScenario[] = [
  ...VALID_SCENARIOS,
  [PARAMATTHA_TILES_170, PARAMATTHA_TILES_170],
  [CITTAS, RUPAS],
];

export function generatePairChallenge(rng: Rng = Math.random): PairChallenge {
  const wantCompatible = rng() < 0.5;
  const scenarios = wantCompatible ? VALID_SCENARIOS : ANY_SCENARIOS;
  let last: PairChallenge | undefined;
  for (let attempt = 0; attempt < 400; attempt++) {
    const [poolA, poolB] = pick(scenarios, rng);
    const a = pick(poolA, rng);
    const b = pick(poolB, rng);
    if (a.id === b.id) continue;
    const movingSide = pick(SIDES, rng);
    const anchorSide = oppositeEdge(movingSide);
    const verdict = evaluateEdgeCompatibility(a, movingSide, b, anchorSide);
    last = { kind: "pair", movingId: a.id, movingSide, anchorId: b.id, anchorSide, verdict };
    if (verdict.compatible === wantCompatible) return last;
  }
  // Rarely reached (degenerate RNG): any pair is still a legitimate question.
  if (last) return last;
  const a = CETASIKAS[0]!;
  const b = CITTAS[0]!;
  return { kind: "pair", movingId: a.id, movingSide: "left", anchorId: b.id, anchorSide: "right", verdict: evaluateEdgeCompatibility(a, "left", b, "right") };
}

// ── Challenge 3: quick classification (category → division) ────────────────

export interface ClassifyChallenge {
  readonly kind: "classify";
  readonly tileId: string;
}

export interface ClassifyResult {
  readonly categoryCorrect: boolean;
  readonly divisionCorrect: boolean;
  readonly correct: boolean;
  readonly score: number;
  readonly correctCategory: ParamatthaCategoryId;
  readonly correctDivisionId: string;
}

export const CLASSIFY_CATEGORY_SCORE = 20;
export const CLASSIFY_DIVISION_SCORE = 40;
export const CLASSIFY_CATEGORIES: readonly ParamatthaCategoryId[] = ["citta", "cetasika", "rupa", "nibbana"];

/** Nibbāna is a single tile, so it is drawn rarely; the other three share the rest. */
const CLASSIFY_WEIGHTS: readonly (readonly [ParamatthaCategoryId, number])[] = [
  ["citta", 35],
  ["cetasika", 32],
  ["rupa", 28],
  ["nibbana", 5],
];

export function generateClassifyChallenge(rng: Rng = Math.random): ClassifyChallenge {
  let roll = rng() * 100;
  let category: ParamatthaCategoryId = "nibbana";
  for (const [cat, weight] of CLASSIFY_WEIGHTS) {
    if (roll < weight) {
      category = cat;
      break;
    }
    roll -= weight;
  }
  const pool = PARAMATTHA_TILES_170.filter((t) => t.hierarchy.category === category);
  return { kind: "classify", tileId: pick(pool, rng).id };
}

/** Divisions of one category, in catalog order (the second step of the game). */
export function getClassifyDivisionOptions(
  category: ParamatthaCategoryId,
  lang: AvataraLang
): readonly FilterOptionItem[] {
  return getCascadeFilterOptions({ category, divisionId: "all", subgroupId: "all", query: "" }, lang).divisions;
}

/**
 * `divisionId` is null when the category was wrong (step 2 never happens) or when the
 * category has a single division (then the second step is skipped and counts as right).
 */
export function evaluateClassify(
  challenge: ClassifyChallenge,
  category: ParamatthaCategoryId,
  divisionId: string | null,
  usedHint: boolean
): ClassifyResult {
  const tile = PARAMATTHA_TILE_MAP.get(challenge.tileId)!;
  const categoryCorrect = category === tile.hierarchy.category;
  const divisionCorrect = categoryCorrect && divisionId === tile.hierarchy.divisionId;
  const raw =
    (categoryCorrect ? CLASSIFY_CATEGORY_SCORE : 0) + (divisionCorrect ? CLASSIFY_DIVISION_SCORE : 0);
  return {
    categoryCorrect,
    divisionCorrect,
    correct: categoryCorrect && divisionCorrect,
    score: usedHint ? Math.round(raw / 2) : raw,
    correctCategory: tile.hierarchy.category,
    correctDivisionId: tile.hierarchy.divisionId,
  };
}

// ── Persistent scoreboard ───────────────────────────────────────────────────

export function createEmptyChallengeStats(): ChallengeStats {
  return {
    streak: 0,
    bestStreak: 0,
    kinds: {
      concomitance: { answered: 0, correct: 0, score: 0 },
      pair: { answered: 0, correct: 0, score: 0 },
      classify: { answered: 0, correct: 0, score: 0 },
    },
  };
}

export function recordChallengeResult(
  stats: ChallengeStats,
  kind: ChallengeKindId,
  correct: boolean,
  points: number
): ChallengeStats {
  const prev = stats.kinds[kind];
  const streak = correct ? stats.streak + 1 : 0;
  return {
    streak,
    bestStreak: Math.max(stats.bestStreak, streak),
    kinds: {
      ...stats.kinds,
      [kind]: { answered: prev.answered + 1, correct: prev.correct + (correct ? 1 : 0), score: prev.score + points },
    },
  };
}

export function summarizeChallengeStats(stats: ChallengeStats): {
  readonly score: number;
  readonly answered: number;
  readonly correct: number;
} {
  return CHALLENGE_KINDS.reduce(
    (acc, k) => ({
      score: acc.score + stats.kinds[k].score,
      answered: acc.answered + stats.kinds[k].answered,
      correct: acc.correct + stats.kinds[k].correct,
    }),
    { score: 0, answered: 0, correct: 0 }
  );
}

/** Defensive normalisation of untrusted (stored / imported) stats. */
export function sanitizeChallengeStats(raw: unknown): ChallengeStats {
  const empty = createEmptyChallengeStats();
  if (!raw || typeof raw !== "object") return empty;
  const obj = raw as Record<string, unknown>;
  const int = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  const kindsRaw = obj.kinds && typeof obj.kinds === "object" ? (obj.kinds as Record<string, unknown>) : {};
  const kinds = { ...empty.kinds };
  for (const k of CHALLENGE_KINDS) {
    const r = kindsRaw[k] && typeof kindsRaw[k] === "object" ? (kindsRaw[k] as Record<string, unknown>) : {};
    const answered = int(r.answered);
    kinds[k] = { answered, correct: Math.min(int(r.correct), answered), score: int(r.score) };
  }
  const streak = int(obj.streak);
  return { streak, bestStreak: Math.max(int(obj.bestStreak), streak), kinds };
}

/** Merge two snapshots of the scoreboard: counters only grow, the streak follows the newer side. */
export function mergeChallengeStats(newer: ChallengeStats, older: ChallengeStats): ChallengeStats {
  const kinds = { ...newer.kinds };
  for (const k of CHALLENGE_KINDS) {
    const a = newer.kinds[k];
    const b = older.kinds[k];
    kinds[k] = {
      answered: Math.max(a.answered, b.answered),
      correct: Math.max(a.correct, b.correct),
      score: Math.max(a.score, b.score),
    };
  }
  return { streak: newer.streak, bestStreak: Math.max(newer.bestStreak, older.bestStreak), kinds };
}

export type Challenge = ConcomitanceChallenge | PairChallenge | ClassifyChallenge;

export function evaluatePair(challenge: PairChallenge, answerCompatible: boolean): PairResult {
  const correct = answerCompatible === challenge.verdict.compatible;
  return { correct, score: correct ? PAIR_CORRECT_SCORE : 0, verdict: challenge.verdict };
}
