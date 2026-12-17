// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvataraGameView, type GameViewCallbacks } from "../../src/abhidhammavatara/game-view.js";
import { createEmptyAvataraProgress } from "../../src/abhidhammavatara/storage.js";
import type { AvataraDataset, AvataraProgressSnapshot } from "../../src/abhidhammavatara/types.js";

const L = (s: string) => ({ pt: s, en: s, es: s });

const gatha = (id: string, chapter: number) => ({
  id, chapter, paliGatha: "Cittaṃ cetasikaṃ", maskedGatha: "___[1]___ ___[2]___",
  missingTokens: ["Cittaṃ", "cetasikaṃ"], tokenOptions: ["Cittaṃ", "cetasikaṃ", "vipāko"],
  translation: L("tr"), tikaPrompt: L("pick"), tikaOptions: [L("wrong"), L("right")], correctTikaIndex: 1,
  explanation: L("because"), mulaSegId: 21, tikaSegId: 836,
});
const matrix = (id: string, chapter: number) => ({
  id, chapter, foldLabel: L("89"), prompt: L("total?"), paliContext: "Ekūnanavuti",
  options: [L("89"), L("40")], correctIndex: 0, explanation: L("fold"), numericalFormula: "21+12", mulaSegId: 9,
});
const codana = (id: string, chapter: number) => ({
  id, chapter, debateTitle: L("debate"), opponentThesis: L("thesis"), paliObjection: "Ahaṃ",
  fallacyDiagnosisOptions: [L("f0"), L("f1")], correctFallacyIndex: 1,
  refutationOptions: [L("r0"), L("r1")], correctRefutationIndex: 0, tikaAuthority: L("authority"), mulaSegId: 5, tikaSegId: 7,
});
const lakkhana = (id: string, chapter: number, variant: "tetrad" | "simile") => ({
  id, chapter, variant, clueLabel: L("clue"), clueText: L("ct"), paliClue: "Dhammā",
  options: [L("o0"), L("o1")], correctIndex: 0, explanation: L("lk"), mulaSegId: 3,
});

const dataset = (over: Partial<Record<string, unknown[]>> = {}): AvataraDataset => ({
  schemaVersion: 1,
  generatedAt: "2026-12-13T00:00:00Z",
  acts: [], chapters: [{ chapter: 1, paliSubhead: "Citta", title: L("One") }, { chapter: 2, paliSubhead: "Cetasika", title: L("Two") }], units: [], cards: [],
  games: {
    gathaForge: over.gathaForge ?? [gatha("gf1", 1), gatha("gf2", 2)],
    ekavidhadiMatrix: over.ekavidhadiMatrix ?? [matrix("mx1", 1)],
    codanaArena: over.codanaArena ?? [codana("cd1", 1)],
    lakkhanaUpama: over.lakkhanaUpama ?? [lakkhana("lu1", 1, "tetrad"), lakkhana("lu2", 1, "simile")],
  },
} as unknown as AvataraDataset);

describe("game view: lobby and every mode, played through the buttons", () => {
  let container: HTMLElement;
  let progress: AvataraProgressSnapshot;
  let callbacks: GameViewCallbacks;
  let view: AvataraGameView;
  const rerender = (ds: AvataraDataset = dataset()) => view.render(container, ds, progress, "en", callbacks);

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    progress = createEmptyAvataraProgress();
    callbacks = {
      onRecordAttempt: vi.fn(({ baseScore }: { baseScore: number }) => ({ awardedScore: baseScore, newStreak: 1 })),
      onRecordSession: vi.fn(),
    } as unknown as GameViewCallbacks;
    view = new AvataraGameView();
  });
  afterEach(() => { document.body.innerHTML = ""; });

  it("filters the lobby by chapter and shows each mode's count", () => {
    rerender();
    const filter = container.querySelector<HTMLSelectElement>("[data-game-chapter-filter]")!;
    filter.value = "2";
    filter.dispatchEvent(new Event("change"));
    expect(container.querySelectorAll("[data-play-mode]").length).toBe(4);
    filter.value = "all";
    filter.dispatchEvent(new Event("change"));
    expect(container.querySelector('[data-mode="gatha_forge"]')).not.toBeNull();
  });

  it("plays Gāthā Forge: choose tokens, clear them, choose the tika, submit and continue", () => {
    rerender();
    container.querySelector<HTMLButtonElement>('[data-play-mode="gatha_forge"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-gatha-token="Cittaṃ"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-gatha-token="cetasikaṃ"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-gatha-clear]')!.click();
    container.querySelector<HTMLButtonElement>('[data-gatha-token="Cittaṃ"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-gatha-token="cetasikaṃ"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-gatha-tika="1"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-action="submit-answer"]')!.click();
    expect(callbacks.onRecordAttempt).toHaveBeenCalled();
    container.querySelector<HTMLButtonElement>('[data-action="next-challenge"]')!.click();
    expect(container.querySelector('[data-action="next-challenge"]')).toBeNull();
  });

  it("ignores extra tokens beyond the gap count and a tap after the answer is locked", () => {
    rerender();
    container.querySelector<HTMLButtonElement>('[data-play-mode="gatha_forge"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-gatha-token="Cittaṃ"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-gatha-token="cetasikaṃ"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-gatha-token="vipāko"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-gatha-tika="0"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-action="submit-answer"]')!.click();
    // the answer is now locked: a token tap does nothing
    container.querySelector<HTMLButtonElement>('[data-gatha-token="Cittaṃ"]')?.click();
    expect(container.querySelector('[data-action="next-challenge"]')).not.toBeNull();
  });

  it("plays the Ekavidhādi matrix and a correct answer", () => {
    rerender();
    container.querySelector<HTMLButtonElement>('[data-play-mode="ekavidhadi_matrix"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-single-choice="0"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-action="submit-answer"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-action="next-challenge"]')!.click();
    expect(container.textContent).toBeTruthy();
  });

  it("plays Codana Arena: a fallacy and a refutation, then submit", () => {
    rerender();
    container.querySelector<HTMLButtonElement>('[data-play-mode="codana_arena"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-codana-fallacy="1"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-codana-refutation="0"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-action="submit-answer"]')!.click();
    expect(container.textContent).toContain("authority");
    container.querySelector<HTMLButtonElement>('[data-action="next-challenge"]')!.click();
  });

  it("plays Codana Arena with a wrong fallacy and a wrong refutation", () => {
    rerender();
    container.querySelector<HTMLButtonElement>('[data-play-mode="codana_arena"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-codana-fallacy="0"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-codana-refutation="1"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-action="submit-answer"]')!.click();
    expect(container.querySelector(".is-wrong-opt")).not.toBeNull();
  });

  it("plays Lakkhaṇa Upamā in both variants, right and wrong", () => {
    rerender();
    container.querySelector<HTMLButtonElement>('[data-play-mode="lakkhana_upama"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-single-choice="0"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-action="submit-answer"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-action="next-challenge"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-single-choice="1"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-action="submit-answer"]')!.click();
    expect(container.querySelector(".is-wrong-opt")).not.toBeNull();
  });

  it("finishes the session with a summary, replays the mode and returns to the lobby", () => {
    rerender();
    container.querySelector<HTMLButtonElement>('[data-play-mode="codana_arena"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-codana-fallacy="1"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-codana-refutation="0"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-action="submit-answer"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-action="next-challenge"]')!.click();
    expect(callbacks.onRecordSession).toHaveBeenCalledTimes(1);
    container.querySelector<HTMLButtonElement>('[data-action="replay-mode"]')!.click();
    expect(container.querySelector('[data-codana-fallacy="0"]')).not.toBeNull();
    container.querySelector<HTMLButtonElement>('[data-action="back-lobby"]')?.click();
    expect(container.querySelector("[data-play-mode]")).not.toBeNull();
  });

  it("disables the play button of a mode with no challenges in the chosen chapter", () => {
    rerender(dataset({ codanaArena: [] }));
    const play = container.querySelector<HTMLButtonElement>('[data-play-mode="codana_arena"]')!;
    expect(play.disabled).toBe(true);
    play.click();
    expect(container.querySelector('[data-codana-fallacy="0"]')).toBeNull();
  });

  it("shows the recent sessions and the chosen chapter in the filter", () => {
    const withHistory = {
      ...progress,
      game: {
        ...progress.game,
        recentSessions: [
          { id: "s1", mode: "codana_arena", chapterFilter: null, score: 40, correct: 1, total: 2, playedAt: 1_700_000_000_000 },
          { id: "s2", mode: "gatha_forge", chapterFilter: 2, score: 0, correct: 0, total: 0, playedAt: 1_700_000_100_000 },
        ],
      },
    } as unknown as AvataraProgressSnapshot;
    callbacks = { ...callbacks, getProgress: () => withHistory } as unknown as GameViewCallbacks;
    view.setChapterFilter(2);
    rerender();
    expect(container.querySelector('[data-game-chapter-filter] option[value="2"]')!.hasAttribute("selected")).toBe(true);
    expect(container.textContent).toContain("Pariccheda 2");
    expect(container.querySelector("tbody")!.querySelectorAll("tr").length).toBe(2);
  });

  it("leaves a finished session for the lobby from the summary", () => {
    rerender();
    container.querySelector<HTMLButtonElement>('[data-play-mode="codana_arena"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-codana-fallacy="1"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-codana-refutation="0"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-action="submit-answer"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-action="next-challenge"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-action="back-lobby"]')!.click();
    expect(container.querySelector("[data-play-mode]")).not.toBeNull();
  });

  it("leaves the options that are neither right nor chosen plain after an answer", () => {
    const three = { ...matrix("mx3", 1), options: [L("a"), L("b"), L("c")], correctIndex: 0 };
    rerender(dataset({ ekavidhadiMatrix: [three] }));
    container.querySelector<HTMLButtonElement>('[data-play-mode="ekavidhadi_matrix"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-single-choice="1"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-action="submit-answer"]')!.click();
    expect(container.querySelector('[data-single-choice="0"]')!.classList.contains("is-right-opt")).toBe(true);
    expect(container.querySelector('[data-single-choice="1"]')!.classList.contains("is-wrong-opt")).toBe(true);
    const plain = container.querySelector('[data-single-choice="2"]')!;
    expect(plain.classList.contains("is-right-opt") || plain.classList.contains("is-wrong-opt")).toBe(false);
  });

  it("shows an empty clue text as nothing", () => {
    const blank = { ...lakkhana("lb", 1, "simile"), clueText: L("") };
    rerender(dataset({ lakkhanaUpama: [blank] }));
    container.querySelector<HTMLButtonElement>('[data-play-mode="lakkhana_upama"]')!.click();
    expect(container.querySelector(".av-clue-text")!.textContent).toBe("");
  });

  it("resets to the lobby on demand", () => {
    rerender();
    container.querySelector<HTMLButtonElement>('[data-play-mode="gatha_forge"]')!.click();
    view.resetToLobby();
    view.setChapterFilter(2);
    rerender();
    expect(container.querySelector("[data-play-mode]")).not.toBeNull();
  });
});
