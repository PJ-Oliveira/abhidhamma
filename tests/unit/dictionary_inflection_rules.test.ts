/**
 * Every suffix rule of normalizePali, with the exact candidate forms it gives at its shortest word
 * and one letter below. The stems are made of "k" so that only the rule under test applies.
 */
import { describe, expect, it } from "vitest";
import { normalizePali } from "../../src/dictionary.js";

type Case = [token: string, derived: string[]];

const RULES: Record<string, Case[]> = {
  "nominative -o": [["kko", ["kka"]], ["ko", []]],
  "genitive plural -ānaṃ": [["kkānaṃ", ["kka", "kkā", "kkāna"]], ["kānaṃ", ["kāna"]]],
  "accusative -aṃ": [["kkkaṃ", ["kkka"]], ["kkaṃ", []]],
  "i-stem -iyā": [["kkiyā", ["kki", "kkiya"]], ["kiyā", ["kiya"]]],
  "plural -ā": [["kkkā", ["kkka"]], ["kkā", []]],
  "locative -e": [["kkke", ["kkka"]], ["kke", []]],
  "instrumental -ena": [["kkkena", ["kkka"]], ["kkena", []]],
  "u-stem plural -ū": [["kkū", ["kku"]], ["kū", []]],
  "iti sandhi -tīti": [["kktīti", ["kkti"]], ["ktīti", []]],
  "third plural -nti": [["knti", ["kti"]]],
  "instrumental plural -ehi": [["kkkehi", ["kkka"]], ["kkehi", []]],
  "u-stem plural -ūhi": [["kkkūhi", ["kkku"]], ["kkūhi", []]],
  "genitive plural -esaṃ": [["kkkesaṃ", ["kkka", "kkkesa"]], ["kkesaṃ", ["kkesa"]]],
  "dative -āya": [["kkkāya", ["kkkā", "kkka"]], ["kkāya", []]],
  "lengthened -ī": [["kkkī", ["kkki"]], ["kkī", []]],
  "negation na-": [
    ["nakkkk", ["kkkk"]],
    ["nakkk", []],
    ["nakkke", ["nakkka", "kkke", "kkka"]],
    ["nakkkā", ["nakkka", "kkkā", "kkka"]],
    ["nakkko", ["nakkka", "kkko", "kkka"]],
    ["nakkkena", ["nakkka", "kkkena", "kkka"]],
    ["nakkena", ["nakka", "kkena"]],
    ["nakkkehi", ["nakkka", "kkkehi", "kkka"]],
    ["nakkehi", ["nakka", "kkehi"]],
    ["nakkānaṃ", ["nakka", "nakkā", "nakkāna", "kkānaṃ", "kka"]],
    ["nakānaṃ", ["naka", "nakā", "nakāna", "kānaṃ"]],
  ],
  "negation neva-": [
    ["nevakkkk", ["kkkk"]],
    ["nevakkk", []],
    ["nevakkke", ["nevakkka", "kkke", "kkka"]],
    ["nevakkkā", ["nevakkka", "kkkā", "kkka"]],
    ["nevakkko", ["nevakkka", "kkko", "kkka"]],
    ["nevakkkena", ["nevakkka", "kkkena", "kkka"]],
    ["nevakkena", ["nevakka", "kkena"]],
    ["nevakkkehi", ["nevakkka", "kkkehi", "kkka"]],
    ["nevakkehi", ["nevakka", "kkehi"]],
  ],
};

describe("Pāli suffix rules", () => {
  it.each(Object.entries(RULES))("%s", (_rule, cases) => {
    for (const [token, derived] of cases) {
      const forms = normalizePali(token);
      expect(forms[0], token).toBe(token); // the word as written is always tried first
      expect([...forms].sort(), token).toEqual([token, ...derived].sort());
    }
  });
});
