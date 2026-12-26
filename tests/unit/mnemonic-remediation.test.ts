import { describe, it, expect, afterEach } from "vitest";
import { MnemonicLabUI } from "../../src/mnemonic-lab/ui.js";
import { CANONICAL_CITTAS_121, CANONICAL_CITTAS_89, PERIODIC_ELEMENTS_72 } from "../../src/mnemonic-lab/data.js";
import {
  cittaProgressKey,
  computeChapterProgress,
  createInitialProgress,
  getNaryItemsForChapter,
  naryProgressKey,
  pickNextBinaryChallenge,
  pickNextNaryChapterChallenge,
  recordMnemonicAttempt,
  type CanonicalChapterNum,
} from "../../src/mnemonic-lab/engine.js";
import { MULA_SYNTHESIS_ITEMS } from "../../src/mnemonic-lab/chapters/ch0-synthesis.js";
import { mountLab, setLevel, q, qa, click, chapter, settle, type Lang } from "./cov-mnui-helpers.js";

afterEach(async () => {
  (MnemonicLabUI as any).activeVaultChannel?.close?.();
  localStorage.clear();
  await settle();
});

const NARY_CHAPTERS = [2, 3, 4, 5, 6, 7, 8, 9] as CanonicalChapterNum[];
const NARY = NARY_CHAPTERS.flatMap((ch) => getNaryItemsForChapter(ch));
const state = (ui: MnemonicLabUI): any => ui as any;
const button = (host: HTMLElement, sel: string): HTMLButtonElement => q<HTMLButtonElement>(host, sel);
const reverseIds = (host: HTMLElement): string[] => qa(host, "[data-reverse-choice]").map((b) => b.dataset.reverseChoice!);
const synthesisIds = (host: HTMLElement): string[] => qa(host, "[data-syn-choice]").map((b) => b.dataset.synChoice!);

describe("M1 · a solved question counts once", () => {
  it("chapter 1: a wrong answer can be retried, a right one cannot be verified again, not even after moving a switch", () => {
    const { host, ui } = mountLab("en", 1);
    click(host, '[data-bin-mode="challenge"]');
    const target = state(ui).binTargetCitta;
    const wrong = CANONICAL_CITTAS_121.find((c) => c.family === target.family && c.id !== target.id)!;
    click(host, `[data-load-citta="${wrong.id}"]`);
    click(host, "#mnem-bin-verify");
    expect(state(ui).progress.totalAttempts).toBe(1);
    expect(button(host, "#mnem-bin-verify").disabled).toBe(false);

    click(host, `[data-load-citta="${target.id}"]`);
    click(host, "#mnem-bin-verify");
    expect(state(ui).progress).toMatchObject({ totalAttempts: 2, totalCorrect: 1, streak: 1 });
    expect(button(host, "#mnem-bin-verify").disabled).toBe(true);

    click(host, `[data-load-citta="${target.id}"]`); // clears the verdict but not the solved question
    expect(host.querySelector(".mnem-feedback-ok")).toBeNull();
    expect(button(host, "#mnem-bin-verify").disabled).toBe(true);
    button(host, "#mnem-bin-verify").click();
    expect(state(ui).progress.totalAttempts).toBe(2);

    click(host, "#mnem-bin-next");
    expect(button(host, "#mnem-bin-verify").disabled).toBe(false);
  });

  it("a higher rigor level is a new question for the same target", () => {
    const { host, ui } = mountLab("en", 1);
    click(host, '[data-bin-mode="challenge"]');
    click(host, `[data-load-citta="${state(ui).binTargetCitta.id}"]`);
    click(host, "#mnem-bin-verify");
    setLevel(host, 2);
    expect(button(host, "#mnem-bin-verify").disabled).toBe(false);
  });

  it("chapters 2–9: verifying again after a right answer is blocked until the next question", () => {
    const { host, ui } = mountLab("es", 1);
    chapter(host, 4);
    state(ui).narySwitches = { ...state(ui).binTargetNaryItem.switches };
    state(ui).render();
    click(host, "#mnem-nary-verify");
    expect(state(ui).progress).toMatchObject({ totalAttempts: 1, totalCorrect: 1 });
    expect(button(host, "#mnem-nary-verify").disabled).toBe(true);
    button(host, "#mnem-nary-verify").click();
    expect(state(ui).progress.totalAttempts).toBe(1);
    click(host, "#mnem-nary-next");
    expect(button(host, "#mnem-nary-verify").disabled).toBe(false);
  });

  it("alchemy: a wrong mixture can be retried, a valid one is counted once", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-pillar="periodic"]');
    click(host, '[data-per-mode="alchemy"]');
    click(host, "#mnem-chem-clear");
    click(host, "#mnem-chem-verify");
    expect(button(host, "#mnem-chem-verify").disabled).toBe(false);
    click(host, "#mnem-chem-hint");
    click(host, "#mnem-chem-verify");
    expect(state(ui).progress).toMatchObject({ totalAttempts: 2, totalCorrect: 1 });
    expect(button(host, "#mnem-chem-verify").disabled).toBe(true);
    button(host, "#mnem-chem-verify").click();
    expect(state(ui).progress.totalAttempts).toBe(2);
    click(host, "#mnem-chem-next");
    expect(button(host, "#mnem-chem-verify").disabled).toBe(false);
  });
});

describe("M2 · cittas 82–89 of the two enumerations are different cittas", () => {
  it("only those numbers get a separate key in 121 mode", () => {
    expect(cittaProgressKey(81, 121)).toBe("citta:81");
    expect(cittaProgressKey(82, 121)).toBe("citta121:82");
    expect(cittaProgressKey(89, 121)).toBe("citta121:89");
    expect(cittaProgressKey(90, 121)).toBe("citta:90");
    expect(cittaProgressKey(82, 89)).toBe("citta:82");
    expect(cittaProgressKey(85, 121, "reverse")).toBe("rev:citta121:85");
    expect(naryProgressKey("cet:1", "reverse")).toBe("rev:nary:cet:1");
    const at = (pool: readonly { id: number; pali: string }[], id: number) => pool.find((c) => c.id === id)!.pali;
    expect(at(CANONICAL_CITTAS_121, 82)).not.toBe(at(CANONICAL_CITTAS_89, 82));
  });

  it("mastering #82 in 89 mode masters nothing in 121 mode, and the other way round", () => {
    const only89 = recordMnemonicAttempt(createInitialProgress(), "binary", cittaProgressKey(82, 89), true);
    expect(computeChapterProgress(only89, 1, 89).mastered).toBe(1);
    expect(computeChapterProgress(only89, 1, 121).mastered).toBe(0);
    const only121 = recordMnemonicAttempt(createInitialProgress(), "binary", cittaProgressKey(82, 121), true);
    expect(computeChapterProgress(only121, 1, 89).mastered).toBe(0);
    expect(computeChapterProgress(only121, 1, 121).mastered).toBe(1);
  });

  it("a miss comes back only in the enumeration where it happened", () => {
    const missed = recordMnemonicAttempt(createInitialProgress(), "binary", cittaProgressKey(84, 121), false);
    expect(pickNextBinaryChallenge(missed, "all", undefined, 121).id).toBe(84);
    expect(pickNextBinaryChallenge(missed, "all", undefined, 89).id).not.toBe(84);
  });
});

describe("M3 · reverse misses are reviewed in the reverse drill", () => {
  it("the pick functions read the queue of the drill they are asked for", () => {
    const item = getNaryItemsForChapter(6)[7]!;
    let p = recordMnemonicAttempt(createInitialProgress(), "binary", cittaProgressKey(40, 121, "reverse"), false);
    p = recordMnemonicAttempt(p, "binary", naryProgressKey(item.id, "reverse"), false);
    p = { ...p, totalAttempts: 3 }; // misses come back on every other attempt
    expect(pickNextBinaryChallenge(p, "all", undefined, 121, "reverse").id).toBe(40);
    expect(pickNextBinaryChallenge(p, "all", 40, 121, "reverse").id).not.toBe(40);
    expect(pickNextBinaryChallenge(p, "all", undefined, 121).id).not.toBe(40);
    expect(pickNextNaryChapterChallenge(6, p, undefined, "all", "reverse").id).toBe(item.id);
    expect(pickNextNaryChapterChallenge(6, p, item.id, "all", "reverse").id).not.toBe(item.id);
    expect(pickNextNaryChapterChallenge(6, p).id).not.toBe(item.id);
  });

  it.each([1, 5] as const)("chapter %i: a missed question returns after another one", (ch) => {
    const { host, ui } = mountLab("en", 1);
    if (ch !== 1) chapter(host, ch);
    click(host, '[data-nary-drill="reverse"]');
    const current = (): string => String(ch === 1 ? state(ui).binTargetCitta.id : state(ui).binTargetNaryItem.id);
    const missed = current();
    click(host, `[data-reverse-choice="${reverseIds(host).find((id) => id !== missed)}"]`);
    click(host, "#mnem-reverse-next");
    for (let i = 0; i < 2; i++) {
      expect(current()).not.toBe(missed);
      click(host, `[data-reverse-choice="${current()}"]`);
      click(host, "#mnem-reverse-next");
    }
    expect(current()).toBe(missed);
  });
});

describe("M4 · the options of a question do not change while it is on screen", () => {
  it.each([1, 3] as const)("reverse drill, chapter %i: same options in the same order after answering and after a redraw", (ch) => {
    const { host, ui } = mountLab("en", 1);
    if (ch !== 1) chapter(host, ch);
    click(host, '[data-nary-drill="reverse"]');
    const before = reverseIds(host);
    const target = String(ch === 1 ? state(ui).binTargetCitta.id : state(ui).binTargetNaryItem.id);
    click(host, `[data-reverse-choice="${before.find((id) => id !== target)}"]`);
    expect(reverseIds(host)).toEqual(before);
    ui.setLang("pt");
    expect(reverseIds(host)).toEqual(before);
    expect(qa(host, "[data-reverse-choice].is-wrong")).toHaveLength(1);
    const drawn = state(ui).drawnChoices;
    click(host, "#mnem-reverse-next");
    expect(state(ui).drawnChoices).not.toBe(drawn);
    expect(reverseIds(host)).toContain(String(ch === 1 ? state(ui).binTargetCitta.id : state(ui).binTargetNaryItem.id));
  });

  it("synthesis drill: same options after answering; a new question draws new ones", () => {
    const { host, ui } = mountLab("en", 1);
    click(host, '[data-nary-drill="synthesis"]');
    const before = synthesisIds(host);
    click(host, `[data-syn-choice="${state(ui).synthesisTarget.id}"]`);
    expect(synthesisIds(host)).toEqual(before);
    click(host, "#mnem-syn-next");
    expect(synthesisIds(host)).not.toEqual(before);
  });

  it("leaving an answered question by a level, drill or chapter change moves on instead of asking it again", () => {
    const { host, ui } = mountLab("en", 1);
    click(host, '[data-nary-drill="reverse"]');
    const answer = (): number => {
      const id = state(ui).binTargetCitta.id as number;
      click(host, `[data-reverse-choice="${reverseIds(host).find((x) => x !== String(id))}"]`);
      return id;
    };
    let seen = answer();
    setLevel(host, 2);
    expect(state(ui).binTargetCitta.id).not.toBe(seen);
    seen = answer();
    chapter(host, 2);
    chapter(host, 1);
    expect(state(ui).binTargetCitta.id).not.toBe(seen);
    const synthesis = (): string => state(ui).synthesisTarget.id;
    click(host, '[data-nary-drill="synthesis"]');
    const first = synthesis();
    click(host, `[data-syn-choice="${first}"]`);
    click(host, '[data-nary-drill="encode"]');
    expect(synthesis()).not.toBe(first);
  });
});

describe("M5 · the clues of a reverse question fit one option only", () => {
  it.each([89, 121] as const)("chapter 1, %i mode, all levels: no other option has the clues shown", (mode) => {
    const pool = mode === 121 ? CANONICAL_CITTAS_121 : CANONICAL_CITTAS_89;
    const { ui } = mountLab("en", 1);
    const s = state(ui);
    const metric = { mastered: 0, total: 1, percent: 0 };
    const summary = { chapters: { 1: metric }, naryGlobal: metric };
    const labels = new Proxy({}, { get: (_t, k) => String(k) });
    const strings = new Proxy({}, { get: (_t, k) => (k === "naryChapterProgressLabel" ? () => "" : String(k)) });
    const clue = (id: number): string => s.reverseClueChips(pool.find((c) => c.id === id), labels).join("");
    s.binEnumMode = mode;
    for (const level of [1, 3]) {
      s.progress = { ...s.progress, level };
      for (const target of pool) {
        for (const scope of ["all", target.family]) {
          s.binFamilyScope = scope;
          s.binTargetCitta = target;
          s.drawnChoices = null;
          s.renderReverseChallenge(strings, summary);
          const ids = s.drawnChoices.ids.map(Number) as number[];
          expect(new Set(ids).size, `#${target.id}`).toBe(level === 3 ? 6 : 4);
          expect(ids.filter((id) => clue(id) === clue(target.id)), `#${target.id}`).toEqual([target.id]);
        }
      }
    }
  });

  it("chapters 2–9: every item has its own switch combination and its own Pāli label once figures are hidden", () => {
    const { ui } = mountLab("en", 1);
    for (const ch of NARY_CHAPTERS) {
      const items = getNaryItemsForChapter(ch);
      expect(new Set(items.map((i) => JSON.stringify(i.switches))).size, `ch ${ch}`).toBe(items.length);
      expect(new Set(items.map((i) => state(ui).stripPromptSpoilers(i.pali))).size, `ch ${ch}`).toBe(items.length);
    }
  });
});

describe("M6 · Pāli fields hold Pāli", () => {
  // Portuguese words that are not also Pāli words; "pana" or "na" would be false alarms.
  const PORTUGUESE =
    /(?<![\p{L}\p{M}])(?:de|do|da|dos|das|em|nos|nas|sem|com|por|ou|que|qual|quais|entre|antes|cada|único|única|marca|excluídas|presente|lei|planos?|modos?|bases|portas?|objetos?|consciências?|processos|cognitivos|físicas|estações|geradoras|sinônimos|epítetos|nascimento|riso|sorriso|vida|morte|reais|matriz|fatores|mentais|conceito|constante|espelho|dualidade|paradoxo|duelo|elo|fora|verdades|união|sensorial|tríade)(?![\p{L}\p{M}])/iu;

  it("n-ary items and synthesis questions", () => {
    const fields = [
      ...NARY.map((i) => [i.id, i.pali]),
      ...MULA_SYNTHESIS_ITEMS.flatMap((i) => [i.pali, i.answerPali, i.promptPali].map((v) => [i.id, v])),
    ];
    expect(fields.filter(([, v]) => PORTUGUESE.test(v!) || /[çãõêôáéíóú]/i.test(v!.normalize("NFC")))).toEqual([]);
  });
});

describe("M7 · Spanish texts carry what the Portuguese and English ones do", () => {
  const texts: [string, Record<Lang, string>][] = [
    ...PERIODIC_ELEMENTS_72.map((e): [string, Record<Lang, string>] => [`${e.atomicNumber}`, e.lakkhana]),
    ...NARY.flatMap((i): [string, Record<Lang, string>][] => [[`${i.id} name`, i.name], [`${i.id} note`, i.formulaNote]]),
    ...MULA_SYNTHESIS_ITEMS.flatMap((i): [string, Record<Lang, string>][] => [
      [`${i.id} prompt`, i.prompt],
      [`${i.id} answer`, i.answer],
      [`${i.id} explanation`, i.explanation],
    ]),
  ];
  const figures = (s: string): string[] => [...new Set(s.match(/\d+/g) ?? [])].sort();

  it("every figure and source reference shared by Portuguese and English is in the Spanish text", () => {
    const gaps = texts.flatMap(([id, t]) => {
      const es = figures(t.es);
      const lost = figures(t.pt).filter((n) => figures(t.en).includes(n) && !es.includes(n));
      return lost.length > 0 ? [`${id}: ${lost.join(", ")}`] : [];
    });
    expect(gaps).toEqual([]);
  });

  it("no Spanish text is a stub next to the Portuguese one", () => {
    const stubs = texts.filter(([, t]) => t.pt.length > 60 && t.es.length < t.pt.length * 0.5).map(([id]) => id);
    expect(stubs).toEqual([]);
  });

  it("uses the glossary terms for lobha, dosa and mettā", () => {
    const es = texts.map(([, t]) => t.es).join("\n");
    expect(es).not.toMatch(/\bodio\b/i);
    const pt = texts.map(([, t]) => t.pt).join("\n");
    expect(pt).not.toMatch(/bondade amorosa/i);
    expect(NARY.find((i) => /^Lobha$/.test(i.pali))!.name.es).toContain("Avidez");
    expect(NARY.find((i) => /^Dosa$/.test(i.pali))!.name.es).toContain("Aversión");
  });
});
