import { describe, it, expect, afterEach } from "vitest";
import { getSubmatricesForChapter } from "../../src/mnemonic-lab/nary-chapters-data.js";
import { mountLab, qa, chapter, settle } from "./cov-mnui-helpers.js";

afterEach(async () => {
  await settle();
});

describe("Mnemonic Lab: the submatrix bar follows the chapter's submatrices", () => {
  for (const level of [2, 3] as const) {
    for (const ch of [2, 3, 4, 5, 6, 7, 8, 9]) {
      it(`level ${level}, chapter ${ch} shows the bar only when the chapter has submatrices`, () => {
        const { host } = mountLab("en", level);
        chapter(host, ch);
        const hasSubs = getSubmatricesForChapter(ch as any).length > 0;
        const bar = qa(host, "[data-nary-submatrix]");
        if (hasSubs) expect(bar.length).toBeGreaterThan(0);
        else expect(bar.length).toBe(0);
      });
    }
  }
});
