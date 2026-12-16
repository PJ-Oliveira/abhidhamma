import { afterEach, describe, expect, it, vi } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  applyAvataraAnkiRating,
  buildAvataraAnkiDeck,
  createEmptyAvataraAnkiState,
  loadAvataraAnkiState,
  saveAvataraAnkiState,
  summarizeChapter,
  summarizeDeck,
} from "../../src/abhidhammavatara/anki-engine.js";
import { AvataraAnkiView, type AvataraAnkiViewData } from "../../src/abhidhammavatara/anki-view.js";
import { parseVerseBank } from "../../src/abhidhammavatara/verse-quest-engine.js";
import type { VerseItem } from "../../src/abhidhammavatara/verse-quest-types.js";

const ROOT = path.resolve(__dirname, "../..");
const BANK: readonly VerseItem[] = parseVerseBank(
  JSON.parse(fs.readFileSync(path.join(ROOT, "data/srs/abhidhammavatara_verses.json"), "utf8"))
)!;
const NOW = Date.UTC(2026, 0, 10, 12, 0, 0);
const small = (from: number, count: number) => BANK.filter((v) => v.chapter === 1).slice(from, from + count);

describe("engine: storage availability", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  afterEach(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
  });

  it("falls back to an empty state and silent saves when localStorage does not exist", () => {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: undefined });
    expect(loadAvataraAnkiState(undefined, NOW).cards).toEqual({});
    expect(() => saveAvataraAnkiState(createEmptyAvataraAnkiState(NOW))).not.toThrow();
  });

  it("falls back when reading localStorage throws (privacy mode)", () => {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new Error("denied");
      },
    });
    expect(loadAvataraAnkiState(undefined, NOW).cards).toEqual({});
    expect(() => saveAvataraAnkiState(createEmptyAvataraAnkiState(NOW))).not.toThrow();
  });

  it("keeps working in memory when setItem throws (quota exceeded)", () => {
    const storage = {
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(() => saveAvataraAnkiState(createEmptyAvataraAnkiState(NOW), storage)).not.toThrow();
  });
});

describe("engine: summaries of a deck in progress", () => {
  const deck = buildAvataraAnkiDeck(small(0, 3));

  it("counts started, memorised and due cards, and leaves the rest as new", () => {
    let state = createEmptyAvataraAnkiState(NOW);
    state = applyAvataraAnkiRating(state, deck.cards[0]!.id, 4, NOW); // graduates: not due now
    state = applyAvataraAnkiRating(state, deck.cards[1]!.id, 1, NOW); // learning: due within the window
    const ch = summarizeChapter(deck, state, 1, NOW);
    expect(ch.total).toBe(3);
    expect(ch.started).toBe(2);
    expect(ch.newLeft).toBe(1);
    expect(ch.dueNow).toBeGreaterThanOrEqual(1);
    const all = summarizeDeck(deck, state, NOW);
    expect(all.started).toBe(2);
    expect(all.memorized).toBe(ch.memorized);
  });

  it("summarises a chapter that does not exist as empty", () => {
    expect(summarizeChapter(deck, createEmptyAvataraAnkiState(NOW), 99, NOW)).toMatchObject({ total: 0, started: 0, newLeft: 0 });
  });
});

describe("view: states, completion screen and fallbacks", () => {
  const deck = buildAvataraAnkiDeck(small(0, 2));
  const data = (over: Partial<AvataraAnkiViewData> = {}): AvataraAnkiViewData => ({
    deck,
    state: createEmptyAvataraAnkiState(NOW),
    lang: "pt",
    chapterInfo: new Map(),
    loadFailed: false,
    nowMs: NOW,
    ...over,
  });
  /** Mounts the view the way the parent does: every rating is saved and the view is drawn again. */
  const mountView = (d: AvataraAnkiViewData) => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const view = new AvataraAnkiView();
    let current = d;
    const callbacks = {
      onUpdate: (next: AvataraAnkiViewData["state"]) => {
        current = { ...current, state: next };
        view.render(host, current, callbacks);
      },
    };
    view.render(host, current, callbacks);
    return { host, view };
  };

  it("shows a loading note, then the failure note, while there is no deck", () => {
    expect(mountView(data({ deck: null })).host.textContent).toContain("Carregando");
    expect(mountView(data({ deck: null, loadFailed: true, lang: "en" })).host.textContent).toContain("could not be loaded");
    expect(mountView(data({ deck: null, loadFailed: true, lang: "es" })).host.textContent).toContain("No se pudieron cargar");
  });

  const DONE: Record<"pt" | "en" | "es", RegExp> = {
    pt: /^\d+ cartões avaliados\.$/,
    en: /^\d+ cards reviewed\.$/,
    es: /^\d+ tarjetas evaluadas\.$/,
  };
  for (const lang of ["pt", "en", "es"] as const) {
    it(`finishes a session and reports the count in ${lang}, then returns to the chapters`, () => {
      const { host } = mountView(data({ lang }));
      host.querySelector<HTMLButtonElement>('[data-anki-start="1"]')!.click();
      // A new card rated Easy may come back once inside the learn-ahead window, so rate until the end screen.
      for (let guard = 0; guard < 20 && host.querySelector("[data-anki-reveal]"); guard++) {
        host.querySelector<HTMLButtonElement>("[data-anki-reveal]")!.click();
        host.querySelector<HTMLButtonElement>('[data-anki-rate="4"]')!.click();
      }
      expect(host.querySelector(".av-anki-done p")!.textContent).toMatch(DONE[lang]);
      host.querySelector<HTMLButtonElement>("[data-anki-exit]")!.click();
      expect(host.querySelector("[data-anki-start]")).not.toBeNull();
    });
  }

  it("leaves a running session from the exit button on a card", () => {
    const { host } = mountView(data());
    host.querySelector<HTMLButtonElement>('[data-anki-start="1"]')!.click();
    host.querySelector<HTMLButtonElement>("[data-anki-exit]")!.click();
    expect(host.querySelector(".av-anki-pali")).toBeNull();
    expect(host.querySelector("[data-anki-start]")).not.toBeNull();
  });

  it("falls back to the overview when the card of the running session is no longer in the deck", () => {
    const { host, view } = mountView(data());
    host.querySelector<HTMLButtonElement>('[data-anki-start="1"]')!.click();
    view.render(host, data({ deck: buildAvataraAnkiDeck(small(5, 2)) }), { onUpdate: vi.fn() });
    expect(host.querySelector(".av-anki-pali")).toBeNull();
    expect(host.querySelector("[data-anki-start]")).not.toBeNull();
  });

  it("ignores a start request while the deck is missing", () => {
    const { host, view } = mountView(data());
    const start = host.querySelector<HTMLButtonElement>('[data-anki-start="1"]')!;
    view.render(host, data({ deck: null }), { onUpdate: vi.fn() });
    expect(() => start.click()).not.toThrow();
  });

  it("ignores a rating when no session is running", () => {
    const onUpdate = vi.fn();
    const host = document.createElement("div");
    const view = new AvataraAnkiView();
    view.render(host, data(), { onUpdate });
    (view as unknown as { rate: (r: number) => void }).rate(3);
    expect(onUpdate).not.toHaveBeenCalled();
  });

  describe("keyboard lookup of a Pāli word", () => {
    // The dictionary is opened by the learner first; a word only feeds an open panel.
    const openDictionary = () => {
      document.getElementById("side-panel")?.remove();
      const side = document.createElement("aside");
      side.id = "side-panel";
      side.innerHTML = '<div id="panel-dictionary" class="panel active"></div>';
      document.body.appendChild(side);
      return () => side.remove();
    };
    afterEach(() => document.getElementById("side-panel")?.remove());
    const open = () => {
      openDictionary();
      const { host } = mountView(data());
      host.querySelector<HTMLButtonElement>('[data-anki-start="1"]')!.click();
      const pali = host.querySelector<HTMLElement>(".av-anki-pali")!;
      const seen: string[] = [];
      const listener = (e: Event) => seen.push((e as CustomEvent<{ word: string }>).detail.word);
      window.addEventListener("paliWordSelected", listener);
      return { pali, seen, done: () => window.removeEventListener("paliWordSelected", listener) };
    };
    const press = (el: HTMLElement, key: string) => el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));

    it("looks the word up on Enter and Space", () => {
      const { pali, seen, done } = open();
      const word = pali.querySelector<HTMLElement>(".pali-word")!;
      press(word, "Enter");
      press(word, " ");
      done();
      expect(seen).toEqual([word.dataset.word, word.dataset.word]);
    });

    it("ignores other keys and keys pressed outside a word", () => {
      const { pali, seen, done } = open();
      press(pali.querySelector<HTMLElement>(".pali-word")!, "a");
      press(pali, "Enter");
      done();
      expect(seen).toEqual([]);
    });

    it("never opens a closed dictionary on its own", () => {
      const { pali, seen, done } = open();
      document.getElementById("side-panel")!.classList.add("collapsed");
      const word = pali.querySelector<HTMLElement>(".pali-word")!;
      word.click();
      press(word, "Enter");
      done();
      expect(seen).toEqual([]);
      expect(document.getElementById("side-panel")!.classList.contains("collapsed")).toBe(true);
    });

    it("ignores a click that is not on a word", () => {
      const { pali, seen, done } = open();
      pali.click();
      done();
      expect(seen).toEqual([]);
    });
  });
});

// ── Edge cases: defensive branches of the engine ────────────────────────────

import {
  buildAvataraAnkiQueue,
  isDueInSession,
  newCardsLeftToday,
  normalizeAvataraAnkiState,
  paliDifficulty,
  type AvataraAnkiDeck,
} from "../../src/abhidhammavatara/anki-engine.js";
import { createInitialAnkiCardState } from "../../src/abhidhamma-srs/scheduler.js";

describe("engine: edge cases", () => {
  const deck = buildAvataraAnkiDeck(small(0, 4));

  it("counts no words in an empty verse", () => {
    expect(paliDifficulty([""])).toEqual({ words: 0, letters: 0 });
    expect(paliDifficulty([])).toEqual({ words: 0, letters: 0 });
  });

  it("falls back to a fresh state for anything that is not a version-1 record", () => {
    for (const raw of [null, undefined, "x", 3, [], { version: 2, cards: {} }, {}]) {
      expect(normalizeAvataraAnkiState(raw, NOW).cards).toEqual({});
    }
  });

  it("ignores a cards field that is not an object, and cards whose state is not an object", () => {
    expect(normalizeAvataraAnkiState({ version: 1, cards: "nope" }, NOW).cards).toEqual({});
    expect(normalizeAvataraAnkiState({ version: 1, cards: { a: null, b: 5, c: [] } }, NOW).cards).toEqual({});
  });

  it("repairs a bad config, day and counter without losing the valid cards", () => {
    const good = createInitialAnkiCardState("avk-1", createEmptyAvataraAnkiState(NOW).config);
    const s = normalizeAvataraAnkiState(
      { version: 1, config: "x", newDay: 5, newToday: -3, cards: { "avk-1": good } },
      NOW
    );
    expect(s.cards["avk-1"]).toEqual(good);
    expect(s.newToday).toBe(0);
    expect(typeof s.newDay).toBe("string");
    expect(normalizeAvataraAnkiState({ version: 1, newToday: Number.NaN }, NOW).newToday).toBe(0);
  });

  it("starts empty when storage has nothing saved, and reads the real localStorage by default", () => {
    expect(loadAvataraAnkiState({ getItem: () => null }, NOW).cards).toEqual({});
    localStorage.clear();
    const saved = applyAvataraAnkiRating(createEmptyAvataraAnkiState(NOW), "avk-3", 3, NOW);
    saveAvataraAnkiState(saved);
    expect(loadAvataraAnkiState(undefined, NOW).cards["avk-3"]).toBeDefined();
    localStorage.clear();
  });

  it("counts yesterday's new cards as zero used today", () => {
    const state = { ...createEmptyAvataraAnkiState(NOW), newDay: "2000-01-01", newToday: 99 };
    expect(newCardsLeftToday(state, NOW)).toBe(state.config.newCardsPerDay);
  });

  it("never treats a card that has not been rated as due in the session", () => {
    expect(isDueInSession(createInitialAnkiCardState("avk-1", createEmptyAvataraAnkiState(NOW).config), NOW)).toBe(false);
  });

  it("builds an empty queue for an unknown chapter, and orders several due cards by how overdue they are", () => {
    expect(buildAvataraAnkiQueue(deck, createEmptyAvataraAnkiState(NOW), NOW, 99)).toEqual([]);
    let state = createEmptyAvataraAnkiState(NOW);
    const [a, b, c] = deck.cards;
    state = applyAvataraAnkiRating(state, a!.id, 1, NOW);
    state = applyAvataraAnkiRating(state, b!.id, 1, NOW - 60_000);
    state = applyAvataraAnkiRating(state, c!.id, 1, NOW - 30_000);
    const queue = buildAvataraAnkiQueue(deck, state, NOW + 10 * 60_000, 1);
    expect(queue.slice(0, 3)).toEqual([b!.id, c!.id, a!.id]);
  });
});

// ── Edge cases: view branches ──────────────────────────────────────────────

describe("view: edge cases", () => {
  const mk = (cards: VerseItem[], lang: "pt" | "en" | "es" = "pt", extra: Partial<AvataraAnkiViewData> = {}) => {
    const deck = buildAvataraAnkiDeck(cards);
    const host = document.createElement("div");
    const view = new AvataraAnkiView();
    let current: AvataraAnkiViewData = {
      deck,
      state: createEmptyAvataraAnkiState(NOW),
      lang,
      chapterInfo: new Map(),
      loadFailed: false,
      ...extra,
    };
    const callbacks = {
      onUpdate: (next: AvataraAnkiViewData["state"]) => {
        current = { ...current, state: next };
        view.render(host, current, callbacks);
      },
    };
    view.render(host, current, callbacks);
    return { host, view, deck };
  };
  const prologue = BANK.filter((v) => v.chapter === 0).slice(0, 2);

  it("uses the real clock when no time is injected", () => {
    const { host } = mk(small(0, 2));
    expect(host.querySelector("[data-anki-start]")).not.toBeNull();
  });

  it("labels prologue and numbered chapters in every language", () => {
    const expected = { pt: ["Prólogo", "Capítulo 1"], en: ["Prologue", "Chapter 1"], es: ["Prólogo", "Capítulo 1"] } as const;
    for (const lang of ["pt", "en", "es"] as const) {
      const a = mk(prologue, lang);
      a.host.querySelector<HTMLButtonElement>('[data-anki-start="0"]')!.click();
      expect(a.host.querySelector(".av-anki-top span")!.textContent).toContain(expected[lang][0]);
      const b = mk(small(0, 2), lang);
      b.host.querySelector<HTMLButtonElement>('[data-anki-start="1"]')!.click();
      expect(b.host.querySelector(".av-anki-top span")!.textContent).toContain(expected[lang][1]);
    }
  });

  it("starts today's session from the all-chapters button", () => {
    const { host } = mk(small(0, 2));
    host.querySelector<HTMLButtonElement>('[data-anki-start="all"]')!.click();
    expect(host.querySelector(".av-anki-pali")).not.toBeNull();
  });

  it("shows an empty progress bar for a chapter with no cards, and a due marker for chapters with cards due", () => {
    const empty: AvataraAnkiDeck = { cards: [], byChapter: new Map([[1, []]]), chapters: [1], byId: new Map() };
    const host = document.createElement("div");
    new AvataraAnkiView().render(
      host,
      { deck: empty, state: createEmptyAvataraAnkiState(NOW), lang: "en", chapterInfo: new Map(), loadFailed: false, nowMs: NOW },
      { onUpdate: vi.fn() }
    );
    expect(host.querySelector<HTMLElement>(".av-progress-fill")!.style.width).toBe("0%");

    const { host: h2, view } = mk(small(0, 2));
    h2.querySelector<HTMLButtonElement>('[data-anki-start="1"]')!.click();
    h2.querySelector<HTMLButtonElement>("[data-anki-reveal]")!.click();
    h2.querySelector<HTMLButtonElement>('[data-anki-rate="1"]')!.click(); // Again: due again within the window
    h2.querySelector<HTMLButtonElement>("[data-anki-exit]")!.click();
    expect(h2.querySelector(".av-chapter-metrics")!.textContent).toContain("↻");
    void view;
  });

  it("renders a card whose translation is missing in the chosen language without breaking", () => {
    const broken = [{ ...small(0, 1)[0]!, tr: { pt: "só pt" } as unknown as VerseItem["tr"] }];
    const { host } = mk(broken, "en");
    host.querySelector<HTMLButtonElement>('[data-anki-start="1"]')!.click();
    host.querySelector<HTMLButtonElement>("[data-anki-reveal]")!.click();
    expect(host.querySelector(".av-anki-translation")!.textContent).toBe("");
  });

  it("escapes markup in hint words and glosses", () => {
    const first = small(0, 1)[0]!;
    const hints = new Map([[first.n, [{ word: "<b>x</b>", gloss: { pt: "<i>a</i>", en: "<i>a</i>", es: "<i>a</i>" } }]]]);
    const { host } = mk([first], "en", { hints });
    host.querySelector<HTMLButtonElement>('[data-anki-start="1"]')!.click();
    expect(host.querySelector(".av-anki-hints b")).toBeNull();
    expect(host.querySelector(".av-anki-hints")!.textContent).toContain("<b>x</b>");
  });

  it("is safe against stray calls: redraw before render, reveal with no session, rating past the end", () => {
    const fresh = new AvataraAnkiView() as unknown as { redraw: () => void };
    expect(() => fresh.redraw()).not.toThrow();

    const { host, view } = mk(small(0, 2));
    host.querySelector<HTMLButtonElement>('[data-anki-start="1"]')!.click();
    const priv = view as unknown as { session: unknown; rate: (r: number) => void; redraw: () => void };
    const reveal = host.querySelector<HTMLButtonElement>("[data-anki-reveal]")!;
    const saved = priv.session;
    priv.session = null;
    expect(() => reveal.click()).not.toThrow();
    priv.session = saved;
    priv.redraw(); // the click above drew the overview; bring the card back

    for (let guard = 0; guard < 20 && host.querySelector("[data-anki-reveal]"); guard++) {
      host.querySelector<HTMLButtonElement>("[data-anki-reveal]")!.click();
      host.querySelector<HTMLButtonElement>('[data-anki-rate="4"]')!.click();
    }
    expect(host.querySelector(".av-anki-done")).not.toBeNull();
    expect(() => priv.rate(3)).not.toThrow();
  });
});
