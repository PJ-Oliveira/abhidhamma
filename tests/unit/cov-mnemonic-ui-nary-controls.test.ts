import { describe, it, expect, afterEach } from "vitest";
import { MnemonicLabUI } from "../../src/mnemonic-lab/ui.js";
import { getSubmatricesForChapter } from "../../src/mnemonic-lab/nary-chapters-data.js";
import { mountLab, qa, chapter, rng, naryState, click, q, setLevel, settle } from "./cov-mnui-helpers.js";

afterEach(async () => {
  (MnemonicLabUI as any).activeVaultChannel?.close?.();
  await settle();
});

type Walk = { states: Set<string>; labels: Map<string, string> };

/** Random-walk over the switch buttons of the current chapter/submatrix. Asserts per-click invariants. */
function walk(host: HTMLElement, steps: number, rand: () => number, w: Walk): void {
  for (let i = 0; i < steps; i++) {
    const btns = qa<HTMLButtonElement>(host, "[data-nary-key]");
    expect(btns.length).toBeGreaterThan(0);
    const idle = btns.filter((b) => b.getAttribute("aria-pressed") !== "true");
    const pool = idle.length ? idle : btns;
    const b = pool[Math.floor(rand() * pool.length)]!;
    const key = b.dataset.naryKey!;
    const val = b.dataset.naryVal!;
    b.click();
    // after click the same key must exist with exactly one pressed button when that key group is rendered
    const same = qa<HTMLButtonElement>(host, `[data-nary-key="${key}"]`);
    if (same.length) {
      const pressed = same.filter((x) => x.getAttribute("aria-pressed") === "true");
      expect(pressed.length).toBeLessThanOrEqual(1);
      for (const p of pressed) expect(p.classList.contains("active")).toBe(true);
    }
    for (const x of qa<HTMLButtonElement>(host, "[data-nary-key]")) {
      w.labels.set(`${x.dataset.naryKey}=${x.dataset.naryVal}`, (x.textContent ?? "").trim());
      expect(x.classList.contains("active")).toBe(x.getAttribute("aria-pressed") === "true");
    }
    w.states.add(naryState(host));
    void val;
  }
}

describe("Mnemonic Lab UI - N-ary switch controls across chapters, submatrices and rigor levels", () => {
  for (const level of [1, 2, 3] as const) {
    for (let ch = 2; ch <= 9; ch++) {
      it(`ch${ch} level ${level}: random walk keeps switch groups consistent`, () => {
        const { host } = mountLab("pt", level);
        chapter(host, ch);
        const w: Walk = { states: new Set(), labels: new Map() };
        const rand = rng(ch * 31 + level);
        walk(host, 20, rand, w);
        for (const sm of getSubmatricesForChapter(ch as any)) {
          click(host, `[data-nary-submatrix="${sm.id}"]`);
          walk(host, 8, rand, w);
        }
        expect(w.states.size).toBeGreaterThan(3);
        if (level === 1) {
          // verbose labels at level 1 are never shorter than clean ones at level 2 for same option (checked in cross-level test)
          expect(w.labels.size).toBeGreaterThan(3);
        }
      });
    }
  }
});
