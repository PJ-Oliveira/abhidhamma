import { describe, it, expect, afterEach } from "vitest";
import { MnemonicLabUI } from "../../src/mnemonic-lab/ui.js";
import { CANONICAL_CITTAS_121 } from "../../src/mnemonic-lab/data.js";
import {
  MNEMONIC_STORAGE_KEY,
  CHEMICAL_CHALLENGE_CITTA_IDS,
  createInitialProgress,
  getNaryItemsForChapter,
  type MnemonicProgressState,
} from "../../src/mnemonic-lab/engine.js";
import { MULA_SYNTHESIS_ITEMS } from "../../src/mnemonic-lab/chapters/ch0-synthesis.js";
import { cittaProgressKey } from "../../src/mnemonic-lab/engine.js";
import { mountLab, qa, q, click, chapter, settle } from "./cov-mnui-helpers.js";

afterEach(async () => {
  (MnemonicLabUI as any).activeVaultChannel?.close?.();
  await settle();
});

function fullyMastered(level: 1 | 2 | 3 = 1): MnemonicProgressState {
  const bin: Record<string, number> = {};
  for (const c of CANONICAL_CITTAS_121) bin[cittaProgressKey(c.id, 121)] = 1;
  for (let ch = 2; ch <= 9; ch++) for (const it of getNaryItemsForChapter(ch as any)) bin[`nary:${it.id}`] = 1;
  for (const it of MULA_SYNTHESIS_ITEMS) bin[it.id] = 1;
  const per: Record<string, number> = {};
  for (const id of CHEMICAL_CHALLENGE_CITTA_IDS) per[`chem:${id}`] = 1;
  return {
    ...createInitialProgress(),
    level,
    masteredBinary: bin,
    masteredPeriodic: per,
    masteredByLevel: { 1: { ...bin }, 2: { ...bin }, 3: { ...bin } },
  };
}

function mountWith(p: MnemonicProgressState, lang: "pt" | "en" | "es" = "pt") {
  localStorage.setItem(MNEMONIC_STORAGE_KEY, JSON.stringify(p));
  return mountLab(lang);
}

describe("Mnemonic Lab UI - 100% mastered state", () => {
  it("marks every pillar chip, level seal, chapter button and progress meter as complete", () => {
    const { host } = mountWith(fullyMastered(1));
    const chips = qa(host, ".mnem-pillar-prog-chip");
    expect(chips.length).toBe(2);
    for (const c of chips) {
      expect(c.classList.contains("is-complete")).toBe(true);
      expect(c.textContent).toContain("100%");
    }
    for (const lvl of [1, 2, 3]) {
      const seal = q(host, `[data-set-level="${lvl}"]`);
      expect(seal.classList.contains("is-complete")).toBe(true);
    }
    const chBtns = qa(host, ".mnem-chapter-btn");
    expect(chBtns.length).toBe(9);
    for (const b of chBtns) {
      expect(b.classList.contains("is-complete")).toBe(true);
      expect(q(b, ".mnem-chapter-btn-prog").textContent!.trim().startsWith("✓ ")).toBe(true);
    }
    for (const m of qa(host, ".mnem-progress-meter")) expect(m.classList.contains("is-complete")).toBe(true);
  });

  it("challenge scope buttons are flagged complete once a family is fully mastered", () => {
    const { host } = mountWith(fullyMastered(1));
    click(host, '[data-bin-mode="challenge"]');
    const scopeBtns = qa(host, ".mnem-scope-btn[data-bin-scope]").filter((b) => b.dataset.binScope !== "all");
    expect(scopeBtns.length).toBe(8);
    for (const b of scopeBtns) expect(b.classList.contains("is-complete")).toBe(true);
  });

  it("incomplete progress leaves chips, seals and chapter buttons without the complete flag", () => {
    const { host } = mountLab("pt");
    for (const c of qa(host, ".mnem-pillar-prog-chip")) expect(c.classList.contains("is-complete")).toBe(false);
    for (const b of qa(host, ".mnem-chapter-btn")) {
      expect(b.classList.contains("is-complete")).toBe(false);
      expect(q(b, ".mnem-chapter-btn-prog").textContent!.includes("✓")).toBe(false);
    }
    expect(q(host, '[data-set-level="1"]').classList.contains("is-complete")).toBe(false);
  });
});

describe("Mnemonic Lab UI - adaptive SRS (missedQueue) badges", () => {
  it("shows the review badge on a challenge target only when it is in the missed queue; tolerates a missing queue", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-bin-mode="challenge"]');
    const t = (ui as any).binTargetCitta;
    expect(host.querySelector(".mnem-srs-badge")).toBeNull();
    (ui as any).progress = { ...(ui as any).progress, missedQueue: [`citta:${t.id}`] };
    (ui as any).render();
    expect(q(host, ".mnem-srs-badge").textContent).toContain("Revisão Adaptativa");
    // legacy state without a queue must not throw and shows no badge
    const legacy = { ...(ui as any).progress };
    delete legacy.missedQueue;
    (ui as any).progress = legacy;
    (ui as any).render();
    expect(host.querySelector(".mnem-srs-badge")).toBeNull();
  });

  it("N-ary challenge badge follows the same rule for chapters >= 2", () => {
    const { host, ui } = mountLab("pt", 1);
    chapter(host, 3);
    expect(host.querySelector(".mnem-srs-badge")).toBeNull();
    const id = (ui as any).binTargetNaryItem.id;
    (ui as any).progress = { ...(ui as any).progress, missedQueue: [`nary:${id}`] };
    (ui as any).render();
    expect(q(host, ".mnem-srs-badge")).toBeTruthy();
    const legacy = { ...(ui as any).progress };
    delete legacy.missedQueue;
    (ui as any).progress = legacy;
    (ui as any).render();
    expect(host.querySelector(".mnem-srs-badge")).toBeNull();
  });
});

describe("Mnemonic Lab UI - N-ary target scope self-healing", () => {
  it("re-picks a target when the stored one belongs to another chapter, and resets switches/feedback", () => {
    const { host, ui } = mountLab("pt", 1);
    chapter(host, 3);
    const foreign = getNaryItemsForChapter(4)[0]!;
    (ui as any).binTargetNaryItem = foreign;
    (ui as any).narySwitches = { junk: 1 };
    (ui as any).naryFeedback = { isCorrect: false, matchedKeys: [], mismatchedKeys: [] };
    (ui as any).render();
    expect((ui as any).binTargetNaryItem.chapter).toBe(3);
    expect(Object.keys((ui as any).narySwitches)).not.toContain("junk");
    expect((ui as any).naryFeedback).toBeNull();
    expect(host.querySelector(".mnem-challenge-feedback")).toBeNull();
  });

  it("re-picks a target that is outside the selected submatrix scope", () => {
    const { host, ui } = mountLab("pt", 1);
    chapter(host, 2);
    const sms = qa<HTMLButtonElement>(host, "[data-nary-submatrix]").map((b) => b.dataset.narySubmatrix!).filter((x) => x !== "all");
    click(host, `[data-nary-submatrix="${sms[0]}"]`);
    const inScope = getNaryItemsForChapter(2, sms[0]);
    const outScope = getNaryItemsForChapter(2, sms[1]);
    expect(inScope.length).toBeGreaterThan(0);
    expect(outScope.length).toBeGreaterThan(0);
    (ui as any).binTargetNaryItem = outScope[0]!;
    (ui as any).render();
    expect(inScope.map((i) => i.id)).toContain((ui as any).binTargetNaryItem.id);
  });

  it("reverse drill re-picks a target belonging to another chapter and clears stale feedback", () => {
    const { host, ui } = mountLab("pt", 1);
    chapter(host, 3);
    click(host, '[data-nary-drill="reverse"]');
    (ui as any).binTargetNaryItem = getNaryItemsForChapter(5)[0]!;
    (ui as any).reverseFeedback = { isCorrect: false, selectedId: "x", targetId: "y" };
    (ui as any).render();
    expect((ui as any).binTargetNaryItem.chapter).toBe(3);
    expect((ui as any).reverseFeedback).toBeNull();
    expect(host.querySelector(".mnem-challenge-feedback")).toBeNull();
  });
});
