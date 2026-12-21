import { afterEach, describe, expect, it, vi } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { buildAvataraAnkiDeck, createEmptyAvataraAnkiState } from "../../src/abhidhammavatara/anki-engine.js";
import { buildAvataraChoice, CHOICE_DISTRACTORS, seededRandom } from "../../src/abhidhammavatara/anki-choice.js";
import { AvataraAnkiView, type AvataraAnkiViewData } from "../../src/abhidhammavatara/anki-view.js";
import { parseSynonyms, synonymsOf } from "../../src/abhidhammavatara/synonyms.js";
import { parseVerseBank } from "../../src/abhidhammavatara/verse-quest-engine.js";
import type { VerseItem } from "../../src/abhidhammavatara/verse-quest-types.js";
import { parseSkeleton } from "../../src/abhidhammavatara/skeleton-engine.js";

const SKELETON = parseSkeleton(JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../data/srs/abhidhammavatara_skeleton.json"), "utf-8")))!;

const ROOT = path.resolve(__dirname, "../..");
const BANK: readonly VerseItem[] = parseVerseBank(
  JSON.parse(fs.readFileSync(path.join(ROOT, "data/srs/abhidhammavatara_verses.json"), "utf8"))
)!;
const NOW = Date.UTC(2026, 0, 10, 12, 0, 0);
const DECK = buildAvataraAnkiDeck(BANK);

describe("seededRandom", () => {
  it("gives the same numbers for the same seed, all between 0 and 1", () => {
    const a = seededRandom(42);
    const b = seededRandom(42);
    const first = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(first);
    for (const x of first) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});

describe("buildAvataraChoice", () => {
  it("offers the right translation plus distractors, and points at the right one", () => {
    for (const card of DECK.cards.slice(0, 40)) {
      const choice = buildAvataraChoice(DECK, card, "pt");
      expect(choice.options).toHaveLength(CHOICE_DISTRACTORS + 1);
      expect(choice.options[choice.correct]).toBe(card.tr.pt);
      expect(new Set(choice.options).size).toBe(choice.options.length);
    }
  });

  it("is deterministic for a card: the same four options every time", () => {
    const card = DECK.cards[100]!;
    expect(buildAvataraChoice(DECK, card, "en")).toEqual(buildAvataraChoice(DECK, card, "en"));
  });

  it("builds the options in the language asked for", () => {
    const card = DECK.cards[100]!;
    const choice = buildAvataraChoice(DECK, card, "es");
    expect(choice.options[choice.correct]).toBe(card.tr.es);
  });

  it("prefers wrong translations from the same chapter", () => {
    const card = DECK.byChapter.get(5)![10]!;
    const choice = buildAvataraChoice(DECK, card, "pt");
    const wrong = choice.options.filter((_, i) => i !== choice.correct);
    const sameChapter = new Set(DECK.byChapter.get(5)!.map((c) => c.tr.pt));
    for (const text of wrong) expect(sameChapter.has(text)).toBe(true);
  });

  it("uses whatever is available when the deck is small", () => {
    const tiny = buildAvataraAnkiDeck(BANK.filter((v) => v.chapter === 1).slice(0, 2));
    const choice = buildAvataraChoice(tiny, tiny.cards[0]!, "pt");
    expect(choice.options).toHaveLength(2);
    expect(choice.options[choice.correct]).toBe(tiny.cards[0]!.tr.pt);
  });

  it("skips empty or repeated translations when choosing wrong answers", () => {
    const base = DECK.cards[0]!;
    const twin = { ...base, n: base.n + 100000, id: "avk-twin", tr: { pt: base.tr.pt, en: base.tr.en, es: base.tr.es } };
    const blank = { ...base, n: base.n + 100001, id: "avk-blank", tr: { pt: "", en: "", es: "" } };
    const custom = {
      ...DECK,
      cards: [base, twin, blank, ...DECK.cards.slice(1, 6)],
    };
    const choice = buildAvataraChoice(custom, base, "pt");
    expect(choice.options.filter((t) => t === base.tr.pt)).toHaveLength(1);
    expect(choice.options).not.toContain("");
  });

  it("can take the random generator from the caller", () => {
    const card = DECK.cards[7]!;
    const choice = buildAvataraChoice(DECK, card, "pt", seededRandom(1));
    expect(choice.options[choice.correct]).toBe(card.tr.pt);
  });
});

describe("parseSynonyms and synonymsOf", () => {
  it("rejects a file that is not the expected shape", () => {
    expect(parseSynonyms(null)).toBeNull();
    expect(parseSynonyms([])).toBeNull();
    expect(parseSynonyms({ schemaVersion: 2, pt: {} })).toBeNull();
  });

  it("reads each language and keeps at most three non-empty synonyms per word", () => {
    const parsed = parseSynonyms({
      schemaVersion: 1,
      pt: { sati: ["lembrança", "recordação", "atenção viva", "memória"], bad: "x", blank: ["", "  "], mixed: ["ok", 3] },
      en: { sati: ["mindfulness"] },
    })!;
    expect(parsed.get("pt")!.get("sati")).toEqual(["lembrança", "recordação", "atenção viva"]);
    expect(parsed.get("pt")!.has("bad")).toBe(false);
    expect(parsed.get("pt")!.has("blank")).toBe(false);
    expect(parsed.get("pt")!.get("mixed")).toEqual(["ok"]);
    expect(parsed.get("en")!.get("sati")).toEqual(["mindfulness"]);
    expect(parsed.get("es")!.size).toBe(0);
  });

  it("looks a word up exactly first, then in lowercase, and returns nothing when absent", () => {
    const map = new Map([["sati", ["x", "y"]]]);
    expect(synonymsOf(map, "sati")).toEqual(["x", "y"]);
    expect(synonymsOf(map, "Sati")).toEqual(["x", "y"]);
    expect(synonymsOf(map, "cetanā")).toEqual([]);
    expect(synonymsOf(null, "Sati")).toEqual([]);
    expect(synonymsOf(undefined, "Sati")).toEqual([]);
  });
});

describe("Anki view: choice mode", () => {
  const SYN = new Map<string, readonly string[]>([["Abhidhammāvatārena", ["tratado", "compêndio", "sumário"]]]);

  const data = (over: Partial<AvataraAnkiViewData> = {}): AvataraAnkiViewData => ({
    deck: DECK,
    state: createEmptyAvataraAnkiState(NOW),
    lang: "pt",
    chapterInfo: new Map(),
    loadFailed: false,
    nowMs: NOW,
    ...over,
  });

  /** Mounts the view the way the parent does: every rating is saved and the view is drawn again. */
  const mount = (d: AvataraAnkiViewData) => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const view = new AvataraAnkiView();
    const onUpdate = vi.fn();
    let current = d;
    const callbacks = {
      onUpdate: (next: AvataraAnkiViewData["state"]) => {
        onUpdate(next);
        current = { ...current, state: next };
        view.render(host, current, callbacks);
      },
    };
    view.render(host, current, callbacks);
    return { host, onUpdate, view, callbacks };
  };

  const chooseMode = (host: HTMLElement, mode: "cards" | "choice") =>
    host.querySelector<HTMLButtonElement>(`[data-anki-mode="${mode}"]`)!.click();
  const startChapter = (host: HTMLElement, ch: number) =>
    host.querySelector<HTMLButtonElement>(`[data-anki-start="${ch}"]`)!.click();
  const correctIndexOf = (host: HTMLElement) =>
    [...host.querySelectorAll(".av-anki-choices .av-anki-choice")].findIndex((b) => b.classList.contains("is-correct"));

  it("offers the two study modes on the overview and marks the one in use", () => {
    const { host } = mount(data());
    expect(host.querySelector('[data-anki-mode="cards"]')!.getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector('[data-anki-mode="choice"]')!.getAttribute("aria-pressed")).toBe("false");
    expect(host.querySelector(".av-anki-modes")).not.toBeNull();
    chooseMode(host, "choice");
    expect(host.querySelector('[data-anki-mode="choice"]')!.getAttribute("aria-pressed")).toBe("true");
    expect(host.textContent).toContain("Escolha a tradução certa entre quatro");
    chooseMode(host, "cards");
    expect(host.textContent).not.toContain("Escolha a tradução certa entre quatro");
  });

  it("shows four translations to pick from, before any answer", () => {
    const { host } = mount(data());
    chooseMode(host, "choice");
    startChapter(host, 1);
    const options = host.querySelectorAll<HTMLButtonElement>("[data-anki-choice]");
    expect(options).toHaveLength(CHOICE_DISTRACTORS + 1);
    expect(host.querySelector("[data-anki-reveal]")).toBeNull();
    expect(host.querySelector("[data-anki-rate]")).toBeNull();
    expect(host.querySelector(".av-anki-choice-prompt")!.textContent).toContain("Qual é a tradução certa");
    expect(host.querySelector(".av-anki-choice-letter")!.textContent).toBe("A");
  });

  it("rates a right answer Good and then moves on after Próximo", () => {
    const { host, onUpdate } = mount(data());
    chooseMode(host, "choice");
    startChapter(host, 1);
    const firstNumber = currentNumber(host);
    const card = DECK.byId.get("avk-" + currentNumber(host))!;
    const correct = buildAvataraChoice(DECK, card, "pt").correct;
    host.querySelectorAll<HTMLButtonElement>("[data-anki-choice]")[correct]!.click();
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(host.querySelector(".av-anki-choice-result")!.textContent).toBe("Acertou.");
    expect(host.querySelector(".av-anki-choice-result.is-right")).not.toBeNull();
    expect(host.querySelector(".av-anki-choice.is-correct")).not.toBeNull();
    expect(host.querySelector(".av-anki-back")!.textContent).toContain(card.tr.pt);
    expect([...host.querySelectorAll<HTMLButtonElement>(".av-anki-choices .av-anki-choice")].every((b) => b.disabled)).toBe(true);
    expect(currentNumber(host)).toBe(firstNumber);
    expect(Object.keys(onUpdate.mock.calls[0]![0].cards)).toHaveLength(1);
    host.querySelector<HTMLButtonElement>("[data-anki-next]")!.click();
    expect(currentNumber(host)).not.toBe(firstNumber);
    expect(host.querySelector("[data-anki-next]")).toBeNull();
  });

  it("rates a wrong answer Again, marks the right one, and ignores a second pick", () => {
    const { host, onUpdate } = mount(data());
    chooseMode(host, "choice");
    startChapter(host, 1);
    const card = DECK.byId.get("avk-" + currentNumber(host))!;
    const correct = buildAvataraChoice(DECK, card, "pt").correct;
    const wrongIndex = correct === 0 ? 1 : 0;
    host.querySelectorAll<HTMLButtonElement>("[data-anki-choice]")[wrongIndex]!.click();
    expect(host.querySelector(".av-anki-choice-result")!.textContent).toMatch(/Errou\. A tradução certa está marcada em verde\./);
    expect(host.querySelector(".av-anki-choice-result.is-wrong")).not.toBeNull();
    expect(host.querySelector(".av-anki-choice.is-wrong")).not.toBeNull();
    expect(host.querySelectorAll(".av-anki-choice.is-correct")).toHaveLength(1);
    expect(correctIndexOf(host)).toBe(correct);
    // Once answered, the options are disabled and no longer carry the pick handler: nothing is rated twice.
    expect([...host.querySelectorAll<HTMLButtonElement>(".av-anki-choices .av-anki-choice")].every((b) => b.disabled)).toBe(true);
    expect(host.querySelector("[data-anki-choice]")).toBeNull();
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });

  it("uses the same scheduler as the cards: a wrong answer comes back soon", () => {
    const { host, onUpdate } = mount(data());
    chooseMode(host, "choice");
    startChapter(host, 1);
    const card = DECK.byId.get("avk-" + currentNumber(host))!;
    const correct = buildAvataraChoice(DECK, card, "pt").correct;
    host.querySelectorAll<HTMLButtonElement>("[data-anki-choice]")[correct === 0 ? 1 : 0]!.click();
    const state = onUpdate.mock.calls[0]![0];
    expect(state.cards[card.id].phase).toBe("learning");
  });

  it("keeps the options when the screen is drawn again for the same card", () => {
    const { host, view, callbacks } = mount(data());
    chooseMode(host, "choice");
    startChapter(host, 1);
    const before = [...host.querySelectorAll(".av-anki-choice")].map((b) => b.textContent);
    // Another paint of the same card (for example after a re-render from the parent) must not reshuffle.
    view.render(host, data(), callbacks);
    expect([...host.querySelectorAll(".av-anki-choice")].map((b) => b.textContent)).toEqual(before);
  });

  it("leaves a choice sitting from the exit button without rating anything", () => {
    const { host, onUpdate } = mount(data());
    chooseMode(host, "choice");
    startChapter(host, 1);
    host.querySelector<HTMLButtonElement>("[data-anki-exit]")!.click();
    expect(onUpdate).not.toHaveBeenCalled();
    expect(host.querySelector("[data-anki-start]")).not.toBeNull();
  });

  it("finishes a choice session and reports the count", () => {
    const { host, onUpdate } = mount(data());
    chooseMode(host, "choice");
    startChapter(host, 1);
    const total = host.querySelector(".av-anki-top [aria-live]")!.textContent!;
    expect(total).toMatch(/^1 \/ \d+$/);
    // Answer the first card and move on, then exit.
    host.querySelector<HTMLButtonElement>("[data-anki-choice]")!.click();
    host.querySelector<HTMLButtonElement>("[data-anki-next]")!.click();
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(host.querySelector(".av-anki-done")).toBeNull();
  });

  it("falls back to the overview when the card on screen is missing from the deck", () => {
    const { host, view, callbacks } = mount(data());
    chooseMode(host, "choice");
    startChapter(host, 1);
    // The same view is drawn again with a deck that no longer has this card: the sitting is dropped.
    view.render(host, data({ deck: buildAvataraAnkiDeck(BANK.filter((v) => v.chapter === 2)) }), callbacks);
    expect(host.querySelector("[data-anki-start]")).not.toBeNull();
    expect(host.querySelector(".av-anki-choices")).toBeNull();
  });

  it("shows the word's synonyms on hover, and only for words that have them", () => {
    const verse = BANK.find((v) => v.lines.join(" ").includes("Abhidhammāvatārena"))!;
    const { host } = mount(data({ synonyms: SYN, deck: buildAvataraAnkiDeck([verse]) }));
    startChapter(host, verse.chapter);
    const word = host.querySelector<HTMLElement>('.av-anki-pali .pali-word[data-word="Abhidhammāvatārena"]')!;
    expect(word.querySelector(".pali-alts")!.textContent).toBe("tratado · compêndio · sumário");
    const others = [...host.querySelectorAll<HTMLElement>(".av-anki-pali .pali-word")].filter(
      (w) => w.dataset.word !== "Abhidhammāvatārena"
    );
    for (const w of others) expect(w.querySelector(".pali-alts")).toBeNull();
  });

  describe("meaning tips stay on the screen", () => {
    const setup = () => {
      const verse = BANK.find((v) => v.lines.join(" ").includes("Abhidhammāvatārena"))!;
      const { host } = mount(data({ synonyms: SYN, deck: buildAvataraAnkiDeck([verse]) }));
      startChapter(host, verse.chapter);
      const word = host.querySelector<HTMLElement>('.av-anki-pali .pali-word[data-word="Abhidhammāvatārena"]')!;
      const tip = word.querySelector<HTMLElement>(".pali-alts")!;
      const place = (left: number, right: number) =>
        vi.spyOn(tip, "getBoundingClientRect").mockReturnValue({ left, right, width: right - left } as DOMRect);
      return { word, tip, place };
    };
    afterEach(() => vi.restoreAllMocks());

    it("leaves a tip alone when it fits, and ignores words without a tip", () => {
      Object.defineProperty(document.documentElement, "clientWidth", { value: 400, configurable: true });
      const { word, tip, place } = setup();
      place(100, 200);
      word.dispatchEvent(new Event("pointerenter"));
      expect(tip.style.getPropertyValue("--tip-shift")).toBe("0px");
      const plain = document.querySelector<HTMLElement>(".av-anki-pali .pali-word:not(:has(.pali-alts))");
      if (plain) expect(() => plain.dispatchEvent(new Event("focusin"))).not.toThrow();
    });

    it("moves a tip that would run off the left edge back onto the screen", () => {
      const { word, tip, place } = setup();
      place(2, 50);
      word.dispatchEvent(new Event("focusin"));
      expect(tip.style.getPropertyValue("--tip-shift")).toBe("6px");
    });

    it("moves a tip that would run off the right edge back onto the screen", () => {
      Object.defineProperty(document.documentElement, "clientWidth", { value: 360, configurable: true });
      const { word, tip, place } = setup();
      place(300, 380);
      word.dispatchEvent(new Event("pointerenter"));
      expect(tip.style.getPropertyValue("--tip-shift")).toBe("-28px");
    });
  });

  it("opens a word's meaning from the keyboard on the front, and ignores other keys", () => {
    const verse = BANK.find((v) => v.lines.join(" ").includes("Abhidhammāvatārena"))!;
    const { host } = mount(data({ synonyms: SYN, deck: buildAvataraAnkiDeck([verse]) }));
    startChapter(host, verse.chapter);
    const word = host.querySelector<HTMLElement>('.av-anki-pali .pali-word[data-word="Abhidhammāvatārena"]')!;
    word.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
    expect(word.classList.contains("is-open")).toBe(false);
    word.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(word.classList.contains("is-open")).toBe(!!word.dataset.gloss);
  });

  it("shows no synonyms when the file is not loaded", () => {
    const verse = BANK.find((v) => v.lines.join(" ").includes("Abhidhammāvatārena"))!;
    const { host } = mount(data({ deck: buildAvataraAnkiDeck([verse]) }));
    startChapter(host, verse.chapter);
    expect(host.querySelector(".pali-alts")).toBeNull();
  });

  it("ignores an option button that was left on screen after the sitting was exited", () => {
    const { host, onUpdate } = mount(data());
    chooseMode(host, "choice");
    startChapter(host, 1);
    const stale = host.querySelector<HTMLButtonElement>("[data-anki-choice]")!;
    host.querySelector<HTMLButtonElement>("[data-anki-exit]")!.click();
    stale.click();
    expect(onUpdate).not.toHaveBeenCalled();
    expect(host.querySelector(".av-anki-done")).toBeNull();
  });

  it("rates a card only once, even if its option button is clicked again", () => {
    const { host, onUpdate } = mount(data());
    chooseMode(host, "choice");
    startChapter(host, 1);
    const first = host.querySelector<HTMLButtonElement>("[data-anki-choice]")!;
    first.click();
    first.click();
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });

  it("ignores a Next button left on screen when the next card is not yet answered, or the sitting is gone", () => {
    const { host, onUpdate } = mount(data());
    chooseMode(host, "choice");
    startChapter(host, 1);
    host.querySelector<HTMLButtonElement>("[data-anki-choice]")!.click();
    const staleNext = host.querySelector<HTMLButtonElement>("[data-anki-next]")!;
    staleNext.click(); // advances to card 2, which is not answered yet
    const afterFirst = onUpdate.mock.calls.length;
    staleNext.click(); // the old button: card 2 is unanswered, so nothing moves
    expect(host.querySelector(".av-anki-choices")).not.toBeNull();
    expect(onUpdate.mock.calls.length).toBe(afterFirst);
    host.querySelector<HTMLButtonElement>("[data-anki-exit]")!.click();
    staleNext.click(); // the sitting was exited: nothing happens
    expect(host.querySelector(".av-anki-done")).toBeNull();
  });

  it("ignores an option left on screen from the last card, once the sitting is finished", () => {
    const verse = BANK.find((v) => v.chapter === 1)!;
    const { host, onUpdate } = mount(data({ deck: buildAvataraAnkiDeck([verse]) }));
    chooseMode(host, "choice");
    startChapter(host, 1);
    // Answer until the sitting is over: a card rated Good or Again can come back in the same sitting.
    let last: HTMLButtonElement | null = null;
    for (let i = 0; i < 20 && !host.querySelector(".av-anki-done"); i++) {
      last = host.querySelector<HTMLButtonElement>("[data-anki-choice]")!;
      last.click();
      host.querySelector<HTMLButtonElement>("[data-anki-next]")!.click();
    }
    expect(host.querySelector(".av-anki-done")).not.toBeNull();
    const answered = onUpdate.mock.calls.length;
    last!.click();
    expect(onUpdate.mock.calls.length).toBe(answered);
    expect(host.querySelector(".av-anki-done")).not.toBeNull();
  });

  it("shows the back aids from the skeleton alone, when the word list is missing", () => {
    const verse = BANK.find((v) => v.chapter === 1)!;
    const { host } = mount(data({ aids: { words: null, skeleton: SKELETON }, deck: buildAvataraAnkiDeck([verse]) }));
    startChapter(host, 1);
    host.querySelector<HTMLButtonElement>("[data-anki-reveal]")!.click();
    expect(host.querySelector("[data-anki-aids]")).not.toBeNull();
  });
});

/** Number of the verse on screen, read from its reference line ("Verso N · …"). */
function currentNumber(host: HTMLElement): number {
  const m = /Verso (\d+)/.exec(host.querySelector(".av-anki-top")!.textContent ?? "");
  return Number(m![1]);
}
