import { describe, expect, it } from "vitest";
import {
  evaluateCodanaArena,
  evaluateGathaForge,
  evaluateLakkhanaUpama,
} from "../../src/abhidhammavatara/game-engine.js";
import type {
  CodanaArenaChallenge,
  GathaForgeChallenge,
  LakkhanaUpamaChallenge,
} from "../../src/abhidhammavatara/types.js";

const gatha = { missingTokens: ["Cittaṃ", "rūpaṃ"], correctTikaIndex: 1 } as unknown as GathaForgeChallenge;
const codana = { correctFallacyIndex: 0, correctRefutationIndex: 2 } as unknown as CodanaArenaChallenge;
const lakkhana = { correctIndex: 3 } as unknown as LakkhanaUpamaChallenge;

describe("game scoring: partial and wrong answers", () => {
  it("Gāthā Forge gives partial credit for the right ṭīkā with wrong tokens, and none when both are wrong", () => {
    const tikaOnly = evaluateGathaForge(gatha, ["rūpaṃ", "Cittaṃ"], 1);
    expect(tikaOnly).toMatchObject({ isCorrect: false, partialCorrect: true, baseScore: 45 });
    expect(tikaOnly.details).toEqual({ tokensCorrect: false, tikaCorrect: true });

    const wrongLength = evaluateGathaForge(gatha, ["Cittaṃ"], 0);
    expect(wrongLength).toMatchObject({ isCorrect: false, partialCorrect: false, baseScore: 0 });
  });

  it("Codanā Arena gives partial credit for the right refutation alone, and none when both are wrong", () => {
    const refutationOnly = evaluateCodanaArena(codana, 1, 2);
    expect(refutationOnly).toMatchObject({ isCorrect: false, partialCorrect: true, baseScore: 55 });
    expect(refutationOnly.details).toEqual({ fallacyCorrect: false, refutationCorrect: true });

    expect(evaluateCodanaArena(codana, 1, 1)).toMatchObject({ isCorrect: false, partialCorrect: false, baseScore: 0 });
  });

  it("Lakkhaṇa-Upamā scores 100 for the right index and 0 otherwise", () => {
    expect(evaluateLakkhanaUpama(lakkhana, 3)).toMatchObject({ isCorrect: true, baseScore: 100 });
    expect(evaluateLakkhanaUpama(lakkhana, 0)).toMatchObject({ isCorrect: false, partialCorrect: false, baseScore: 0 });
  });
});
