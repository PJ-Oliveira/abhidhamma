import { describe, it, expect, vi } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  AVATARA_ANKI_STORAGE_KEY,
  applyAvataraAnkiRating,
  buildAvataraAnkiDeck,
  buildAvataraAnkiQueue,
  createEmptyAvataraAnkiState,
  loadAvataraAnkiState,
  paliDifficulty,
  saveAvataraAnkiState,
  summarizeDeck,
} from "../../src/abhidhammavatara/anki-engine.js";
import { AvataraAnkiView, type AvataraAnkiViewData } from "../../src/abhidhammavatara/anki-view.js";
import { parseVerseBank } from "../../src/abhidhammavatara/verse-quest-engine.js";
import type { VerseItem } from "../../src/abhidhammavatara/verse-quest-types.js";

const ROOT = path.resolve(__dirname, "../..");
const VERSES: readonly VerseItem[] = (() => {
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, "data/srs/abhidhammavatara_verses.json"), "utf8"));
  const bank = parseVerseBank(raw);
  if (!bank) throw new Error("verse bank failed to parse");
  return bank;
})();

const NOW = Date.UTC(2026, 0, 10, 12, 0, 0);

function memoryStorage(): Pick<Storage, "getItem" | "setItem"> & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
  };
}

describe("Abhidhammāvatāra Anki deck", () => {
  const deck = buildAvataraAnkiDeck(VERSES);

  it("contains every verse exactly once, with unique stable ids", () => {
    expect(deck.cards).toHaveLength(VERSES.length);
    expect(new Set(deck.cards.map((c) => c.id)).size).toBe(VERSES.length);
    expect(deck.byId.get("avk-1")?.n).toBe(1);
  });

  it("keeps chapters in textual order and orders each chapter from easiest to hardest", () => {
    expect(deck.chapters).toEqual([...deck.chapters].sort((a, b) => a - b));
    expect(deck.chapters[0]).toBe(0);
    for (const ch of deck.chapters) {
      const cards = deck.byChapter.get(ch)!;
      for (let i = 1; i < cards.length; i++) {
        const prev = cards[i - 1]!;
        const cur = cards[i]!;
        expect(prev.words <= cur.words).toBe(true);
        if (prev.words === cur.words) expect(prev.letters <= cur.letters).toBe(true);
      }
    }
  });

  it("measures difficulty by Pāli words and letters, not by translation", () => {
    expect(paliDifficulty(["Anantakaruṇāpaññaṃ, tathāgatamanuttaraṃ;"])).toEqual({
      words: 2,
      letters: 37,
    });
  });
});

describe("daily queue and new-card cap", () => {
  const deck = buildAvataraAnkiDeck(VERSES);

  it("starts a chapter with its easiest verses, up to the daily cap", () => {
    const state = createEmptyAvataraAnkiState(NOW);
    const queue = buildAvataraAnkiQueue(deck, state, NOW, 1);
    expect(queue).toHaveLength(Math.min(12, deck.byChapter.get(1)!.length));
    expect(queue[0]).toBe(deck.byChapter.get(1)![0]!.id);
  });

  it("introduces no new cards once today's cap is used", () => {
    const state = { ...createEmptyAvataraAnkiState(NOW), newDay: createEmptyAvataraAnkiState(NOW).newDay, newToday: 12 };
    expect(buildAvataraAnkiQueue(deck, state, NOW)).toEqual([]);
  });

  it("counts a card as new only the first time it is rated, and reviews it again when due", () => {
    let state = createEmptyAvataraAnkiState(NOW);
    state = applyAvataraAnkiRating(state, "avk-1", 3, NOW);
    expect(state.newToday).toBe(1);
    expect(state.cards["avk-1"]?.phase).toBe("learning");

    // Good on a learning card schedules the next step (10 min): due inside the learn-ahead window.
    const queueNow = buildAvataraAnkiQueue(deck, state, NOW);
    expect(queueNow[0]).toBe("avk-1");

    // Rating again does not count as a second new card.
    state = applyAvataraAnkiRating(state, "avk-1", 3, NOW + 11 * 60_000);
    expect(state.newToday).toBe(1);
  });

  it("resets the daily new-card counter on a new local day", () => {
    let state = createEmptyAvataraAnkiState(NOW);
    state = applyAvataraAnkiRating(state, "avk-1", 3, NOW);
    const nextDay = NOW + 2 * 86_400_000;
    state = applyAvataraAnkiRating(state, "avk-2", 3, nextDay);
    expect(state.newToday).toBe(1);
  });
});

describe("summaries and storage", () => {
  const deck = buildAvataraAnkiDeck(VERSES);

  it("summarises the deck: every verse is new until rated", () => {
    const sum = summarizeDeck(deck, createEmptyAvataraAnkiState(NOW), NOW);
    expect(sum.total).toBe(VERSES.length);
    expect(sum.started).toBe(0);
    expect(sum.newLeft).toBe(VERSES.length);
  });

  it("round-trips the state through storage and tolerates corrupt data", () => {
    const storage = memoryStorage();
    let state = createEmptyAvataraAnkiState(NOW);
    state = applyAvataraAnkiRating(state, "avk-5", 4, NOW);
    saveAvataraAnkiState(state, storage);
    expect(storage.data.has(AVATARA_ANKI_STORAGE_KEY)).toBe(true);
    const loaded = loadAvataraAnkiState(storage, NOW);
    expect(loaded.cards["avk-5"]).toEqual(state.cards["avk-5"]);
    expect(loaded.newToday).toBe(1);

    storage.setItem(AVATARA_ANKI_STORAGE_KEY, "{not json");
    expect(loadAvataraAnkiState(storage, NOW).cards).toEqual({});
    storage.setItem(AVATARA_ANKI_STORAGE_KEY, JSON.stringify({ version: 1, cards: { x: { id: "y" } } }));
    expect(loadAvataraAnkiState(storage, NOW).cards).toEqual({});
  });
});

describe("AvataraAnkiView", () => {
  const deck = buildAvataraAnkiDeck(VERSES);

  function viewData(state = createEmptyAvataraAnkiState(NOW)): AvataraAnkiViewData {
    return {
      deck,
      state,
      lang: "pt",
      chapterInfo: new Map([[1, { pali: "Cittaniddeso", title: "Exposição da Consciência" }]]),
      loadFailed: false,
      nowMs: NOW,
    };
  }

  it("shows the overview with one study button per chapter plus today's session", () => {
    const host = document.createElement("div");
    new AvataraAnkiView().render(host, viewData(), { onUpdate: vi.fn() });
    expect(host.querySelectorAll("[data-anki-start]")).toHaveLength(deck.chapters.length + 1);
    expect(host.textContent).toContain("Exposição da Consciência");
  });

  it("walks a card: Pāli first, translation after reveal, rating saves and advances", () => {
    const host = document.createElement("div");
    const onUpdate = vi.fn();
    const view = new AvataraAnkiView();
    view.render(host, viewData(), { onUpdate });

    host.querySelector<HTMLButtonElement>('[data-anki-start="1"]')!.click();
    const first = deck.byChapter.get(1)![0]!;
    const pali = host.querySelector<HTMLElement>(".av-anki-pali")!;
    expect(pali.getAttribute("lang")).toBe("pi");
    expect(pali.textContent).toContain(first.lines[0]!.slice(0, 12));
    expect(host.querySelector(".av-anki-translation")).toBeNull();

    host.querySelector<HTMLButtonElement>("[data-anki-reveal]")!.click();
    expect(host.querySelector(".av-anki-translation")?.textContent).toBe(first.tr.pt);

    host.querySelector<HTMLButtonElement>('[data-anki-rate="3"]')!.click();
    expect(onUpdate).toHaveBeenCalledTimes(1);
    const next = onUpdate.mock.calls[0]![0];
    expect(next.cards[first.id]?.phase).toBe("learning");
    expect(next.newToday).toBe(1);
  });

  it("shows the translation in the selected UI language", () => {
    const host = document.createElement("div");
    const view = new AvataraAnkiView();
    view.render(host, { ...viewData(), lang: "es" }, { onUpdate: vi.fn() });
    host.querySelector<HTMLButtonElement>('[data-anki-start="1"]')!.click();
    host.querySelector<HTMLButtonElement>("[data-anki-reveal]")!.click();
    const first = deck.byChapter.get(1)![0]!;
    expect(host.querySelector(".av-anki-translation")?.textContent).toBe(first.tr.es);
  });

  it("wraps every Pāli word of the card in its own lookup span, keeping the text intact", () => {
    const host = document.createElement("div");
    new AvataraAnkiView().render(host, viewData(), { onUpdate: vi.fn() });
    host.querySelector<HTMLButtonElement>('[data-anki-start="1"]')!.click();
    const first = deck.byChapter.get(1)![0]!;
    const pali = host.querySelector<HTMLElement>(".av-anki-pali")!;
    const words = Array.from(pali.querySelectorAll<HTMLElement>(".pali-word"));
    expect(words.length).toBeGreaterThan(3);
    expect(words.map((w) => w.dataset.word)).toEqual(words.map((w) => w.textContent));
    expect(pali.textContent).toBe(first.lines.join(""));
  });

  it("looks up a single Pāli word in the dictionary, once the learner has opened it, when it is clicked", () => {
    const side = document.createElement("aside");
    side.id = "side-panel";
    side.innerHTML = '<div id="panel-dictionary" class="panel active"></div>';
    document.body.appendChild(side);
    const host = document.createElement("div");
    document.body.appendChild(host);
    new AvataraAnkiView().render(host, viewData(), { onUpdate: vi.fn() });
    host.querySelector<HTMLButtonElement>('[data-anki-start="1"]')!.click();
    const word = host.querySelector<HTMLElement>(".av-anki-pali .pali-word")!;
    const seen: string[] = [];
    const listener = (e: Event) => seen.push((e as CustomEvent<{ word: string }>).detail.word);
    window.addEventListener("paliWordSelected", listener);
    word.click();
    window.removeEventListener("paliWordSelected", listener);
    expect(seen).toEqual([word.dataset.word]);
    host.remove();
    side.remove();
  });

  it("does not look up a phrase: a multi-word selection on the card is ignored", () => {
    const side = document.createElement("aside");
    side.id = "side-panel";
    side.innerHTML = '<div id="panel-dictionary" class="panel active"></div>';
    document.body.appendChild(side);
    const host = document.createElement("div");
    document.body.appendChild(host);
    new AvataraAnkiView().render(host, viewData(), { onUpdate: vi.fn() });
    host.querySelector<HTMLButtonElement>('[data-anki-start="1"]')!.click();
    const pali = host.querySelector<HTMLElement>(".av-anki-pali")!;
    const words = pali.querySelectorAll<HTMLElement>(".pali-word");
    const range = document.createRange();
    range.setStart(words[0]!.firstChild!, 0);
    range.setEnd(words[2]!.firstChild!, words[2]!.textContent!.length);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    const seen: string[] = [];
    const listener = (e: Event) => seen.push((e as CustomEvent<{ word: string }>).detail.word);
    window.addEventListener("paliWordSelected", listener);
    words[1]!.click();
    window.removeEventListener("paliWordSelected", listener);
    window.getSelection()!.removeAllRanges();
    expect(seen).toEqual([]);
    host.remove();
    side.remove();
  });
});
