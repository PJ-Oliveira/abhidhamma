import { describe, it, expect, afterEach } from "vitest";
import { MnemonicLabUI } from "../../src/mnemonic-lab/ui.js";
import { getNaryItemsForChapter } from "../../src/mnemonic-lab/engine.js";
import { getSubmatricesForChapter } from "../../src/mnemonic-lab/nary-chapters-data.js";
import { MULA_SYNTHESIS_ITEMS, SYNTHESIS_AXIS_META } from "../../src/mnemonic-lab/chapters/ch0-synthesis.js";
import { mountLab, qa, q, click, chapter, settle } from "./cov-mnui-helpers.js";

afterEach(async () => {
  (MnemonicLabUI as any).activeVaultChannel?.close?.();
  await settle();
});

describe("Mnemonic Lab UI - reverse drill (chapters 2-9)", () => {
  const strip = (ui: any, s: string) => ui.stripPromptSpoilers(s);

  it("level 1 shows 4 full-name choices; level 2 strips numeric spoilers; level 3 shows 6 Pāli-only choices", () => {
    for (const [level, count] of [[1, 4], [2, 4], [3, 6]] as const) {
      const { host, ui } = mountLab("pt", level);
      chapter(host, 3);
      click(host, '[data-nary-drill="reverse"]');
      const choices = qa<HTMLButtonElement>(host, "[data-reverse-choice]");
      expect(choices.length, `level ${level}`).toBe(count);
      const items = getNaryItemsForChapter(3);
      for (const b of choices) {
        const it = items.find((i) => i.id === b.dataset.reverseChoice)!;
        const pali = q(b, ".mnem-choice-pali").textContent!.trim();
        const nameEl = b.querySelector(".mnem-choice-name");
        if (level === 1) {
          expect(pali).toBe(it.pali);
          expect(nameEl!.textContent!.trim()).toBe(it.name.pt);
        } else if (level === 2) {
          expect(pali).toBe(it.pali);
          expect(nameEl!.textContent!.trim()).toBe(strip(ui, it.name.pt));
        } else {
          expect(pali).toBe(strip(ui, it.pali));
          expect(nameEl).toBeNull();
        }
      }
      // formula anchor only on level 1
      expect(host.textContent!.includes("📐")).toBe(level === 1);
    }
  });

  it("wrong answer marks target correct, selection wrong, rest muted, disables buttons and shows the wrong-message", () => {
    const { host, ui } = mountLab("pt", 1);
    chapter(host, 4);
    click(host, '[data-nary-drill="reverse"]');
    const target = (ui as any).binTargetNaryItem.id as string;
    const wrong = qa<HTMLButtonElement>(host, "[data-reverse-choice]").find((b) => b.dataset.reverseChoice !== target)!;
    const wrongId = wrong.dataset.reverseChoice!;
    wrong.click();
    const all = qa<HTMLButtonElement>(host, "[data-reverse-choice]");
    for (const b of all) {
      expect(b.disabled).toBe(true);
      const id = b.dataset.reverseChoice;
      const cls = id === target ? "is-correct" : id === wrongId ? "is-wrong" : "is-muted";
      expect(b.classList.contains(cls), `${id} -> ${cls}`).toBe(true);
    }
    const fb = q(host, ".mnem-challenge-feedback");
    expect(fb.classList.contains("err")).toBe(true);
    expect(fb.textContent).toContain("❌ Dhamma diferente.");
    expect((ui as any).progress.missedQueue).toContain(`rev:nary:${target}`);
  });

  it("correct answer shows the ok-message and removes the item from the missed queue", () => {
    const { host, ui } = mountLab("pt", 1);
    chapter(host, 4);
    click(host, '[data-nary-drill="reverse"]');
    const target = (ui as any).binTargetNaryItem.id as string;
    click(host, `[data-reverse-choice="${target}"]`);
    const fb = q(host, ".mnem-challenge-feedback");
    expect(fb.classList.contains("ok")).toBe(true);
    expect(fb.textContent).toContain("✅ Decodificação Reversa Exata!");
    expect(q(host, `[data-reverse-choice="${target}"]`).classList.contains("is-correct")).toBe(true);
    expect((ui as any).progress.masteredBinary[`rev:nary:${target}`]).toBe(1);
  });

  it("when the submatrix scope has fewer items than choices (level 3 = 6), distractors come from the whole chapter", () => {
    let found: { ch: number; sm: string; n: number } | null = null;
    for (let ch = 2; ch <= 9 && !found; ch++) {
      for (const sm of getSubmatricesForChapter(ch as any)) {
        const n = getNaryItemsForChapter(ch as any, sm.id).length;
        if (n > 0 && n < 6) {
          found = { ch, sm: sm.id, n };
          break;
        }
      }
    }
    expect(found, "data has a submatrix with 1-5 items").not.toBeNull();
    const { host } = mountLab("pt", 3);
    chapter(host, found!.ch);
    click(host, `[data-nary-submatrix="${found!.sm}"]`);
    click(host, '[data-nary-drill="reverse"]');
    const ids = qa<HTMLButtonElement>(host, "[data-reverse-choice]").map((b) => b.dataset.reverseChoice!);
    expect(ids.length).toBe(6);
    const scopeIds = getNaryItemsForChapter(found!.ch as any, found!.sm).map((i) => i.id);
    for (const sid of scopeIds) expect(ids).toContain(sid);
    expect(ids.filter((i) => !scopeIds.includes(i)).length).toBe(6 - scopeIds.length);
  });
});

describe("Mnemonic Lab UI - cross-chapter synthesis (Mūla 0)", () => {
  it("level 3 asks with the Pāli prompt and 5 Pāli answers; levels 1-2 use translated prompt and 4 answers", () => {
    for (const [level, count] of [[1, 4], [2, 4], [3, 5]] as const) {
      const { host, ui } = mountLab("pt", level);
      click(host, '[data-nary-drill="synthesis"]');
      const t = (ui as any).synthesisTarget;
      const choices = qa<HTMLButtonElement>(host, "[data-syn-choice]");
      expect(choices.length).toBe(count);
      const prompt = q(host, ".mnem-challenge-prompt");
      if (level === 3) {
        expect(q(prompt, ".mnem-pali-badge").textContent).toBe(t.promptPali);
        for (const c of choices) {
          const it = MULA_SYNTHESIS_ITEMS.find((i) => i.id === c.dataset.synChoice)!;
          expect(q(c, ".mnem-choice-pali").textContent!.trim()).toBe(it.answerPali);
          expect(c.querySelector(".mnem-choice-name")).toBeNull();
        }
      } else {
        expect(prompt.querySelector(".mnem-pali-badge")).toBeNull();
        expect(prompt.textContent!.trim()).toBe(t.prompt.pt);
        for (const c of choices) {
          const it = MULA_SYNTHESIS_ITEMS.find((i) => i.id === c.dataset.synChoice)!;
          expect(q(c, ".mnem-choice-name").textContent!.trim()).toBe(it.answer.pt);
          expect(c.querySelector(".mnem-choice-pali")).toBeNull();
        }
      }
      expect(choices.map((c) => c.dataset.synChoice)).toContain(t.id);
    }
  });

  it("answers: correct shows ok-message + chapter jump chips that return to the encoder; wrong shows err-message", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-nary-drill="synthesis"]');
    const t = (ui as any).synthesisTarget;
    click(host, `[data-syn-choice="${t.id}"]`);
    let fb = q(host, ".mnem-challenge-feedback");
    expect(fb.classList.contains("ok")).toBe(true);
    expect(fb.textContent).toContain("✅ Síntese Doutrinária Exata!");
    const chips = qa<HTMLButtonElement>(fb, ".mnem-chapter-jump-chip");
    expect(chips.map((c) => Number(c.dataset.binChapter))).toEqual([...t.chaptersLinked]);
    expect(chips[0]!.textContent).toContain(`Cap. ${t.chaptersLinked[0]}`);
    chips[0]!.click();
    expect((ui as any).naryDrillMode).toBe("encode");
    expect((ui as any).binActiveChapter).toBe(t.chaptersLinked[0]);

    click(host, '[data-nary-drill="synthesis"]');
    const t2 = (ui as any).synthesisTarget;
    const wrongBtn = qa<HTMLButtonElement>(host, "[data-syn-choice]").find((b) => b.dataset.synChoice !== t2.id)!;
    wrongBtn.click();
    fb = q(host, ".mnem-challenge-feedback");
    expect(fb.classList.contains("err")).toBe(true);
    expect(fb.textContent).toContain("❌ Resposta incorreta.");
    for (const b of qa<HTMLButtonElement>(host, "[data-syn-choice]")) {
      const id = b.dataset.synChoice;
      expect(b.classList.contains(id === t2.id ? "is-correct" : id === wrongBtn.dataset.synChoice ? "is-wrong" : "is-muted")).toBe(true);
      expect(b.disabled).toBe(true);
    }
  });

  it("next after a WRONG answer advances to the following item of the lowest-score pool (sorted by id)", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-nary-drill="synthesis"]');
    const cur = (ui as any).synthesisTarget.id as string;
    const wrong = qa<HTMLButtonElement>(host, "[data-syn-choice]").find((b) => b.dataset.synChoice !== cur)!;
    wrong.click(); // wrong -> mastery stays 0, so the current item is still among the lowest
    const sorted = MULA_SYNTHESIS_ITEMS.map((i) => i.id).sort((a, b) => a.localeCompare(b));
    const idx = sorted.indexOf(cur);
    click(host, "#mnem-syn-next");
    expect((ui as any).synthesisTarget.id).toBe(sorted[(idx + 1) % sorted.length]);
  });

  it("next with exactly one lowest-score item walks the score-sorted full list (lowest first, then by id)", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-nary-drill="synthesis"]');
    const cur = (ui as any).synthesisTarget.id as string;
    const ids = MULA_SYNTHESIS_ITEMS.map((i) => i.id).sort((a, b) => a.localeCompare(b));
    const first = ids[ids.length - 1] === cur ? ids[0]! : ids[ids.length - 1]!; // an item other than the current one
    const order = [first, ...ids.filter((i) => i !== first)];
    const mastered: Record<string, number> = {};
    for (const it of MULA_SYNTHESIS_ITEMS) if (it.id !== first) mastered[it.id] = 1;
    (ui as any).progress = {
      ...(ui as any).progress,
      masteredByLevel: { 1: mastered, 2: {}, 3: {} },
      totalAttempts: 0,
    };
    click(host, "#mnem-syn-next");
    // lowest has a single element, so the whole sorted list is used and the successor of the current item is returned
    expect((ui as any).synthesisTarget.id).toBe(order[(order.indexOf(cur) + 1) % order.length]);
  });

  it("axis filter limits the pool; a stale target outside the axis is replaced on render", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-nary-drill="synthesis"]');
    const axis = SYNTHESIS_AXIS_META[1]!.id;
    click(host, `[data-syn-axis="${axis}"]`);
    expect((ui as any).synthesisTarget.axis).toBe(axis);
    const other = MULA_SYNTHESIS_ITEMS.find((i) => i.axis !== axis)!;
    (ui as any).synthesisTarget = other;
    (ui as any).synthesisFeedback = { isCorrect: true, selectedId: other.id };
    (ui as any).render();
    expect((ui as any).synthesisTarget.axis).toBe(axis);
    expect((ui as any).synthesisFeedback).toBeNull();
    expect(host.querySelector(".mnem-challenge-feedback")).toBeNull();
  });

  it("unknown axis id falls back to the complete item pool", () => {
    const { ui } = mountLab("pt", 1);
    (ui as any).synthesisAxis = "no-such-axis";
    expect((ui as any).getSynthesisPool()).toBe(MULA_SYNTHESIS_ITEMS);
  });
});
