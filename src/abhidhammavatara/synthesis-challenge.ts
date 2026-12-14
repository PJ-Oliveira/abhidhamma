import { CITTA_TILES_89, PARAMATTHA_TILE_MAP, PARAMATTHA_TILES_170 } from "./synthesis-catalog.js";
import { CETASIKA_TILES_52 } from "./synthesis-catalog-dhammas.js";
import { evaluateEdgeCompatibility, oppositeEdge } from "./synthesis-engine.js";
import type { CittaCombinatorialProfile, EdgeCompatibilityVerdict, ParamatthaTileSpec, TileEdgeSide } from "./synthesis-types.js";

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

export type Challenge = ConcomitanceChallenge | PairChallenge;

export function evaluatePair(challenge: PairChallenge, answerCompatible: boolean): PairResult {
  const correct = answerCompatible === challenge.verdict.compatible;
  return { correct, score: correct ? PAIR_CORRECT_SCORE : 0, verdict: challenge.verdict };
}
