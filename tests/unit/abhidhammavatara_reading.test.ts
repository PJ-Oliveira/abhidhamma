// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  chapterTreeHtml,
  interlinearHtml,
  loadInterlinearPref,
  readingCopy,
  structureHtml,
  verseCardHtml,
  wireReading,
} from "../../src/abhidhammavatara/reading-view.js";
import {
  glossOf,
  groupNodeOf,
  nodePath,
  parseSkeleton,
  parseWordGloss,
  tokenizeLine,
  type Skeleton,
  type WordGlossMap,
} from "../../src/abhidhammavatara/skeleton-engine.js";
import { PARAMATTHA_TILE_MAP } from "../../src/abhidhammavatara/synthesis-catalog.js";
import { mulberry32 } from "../../src/abhidhammavatara/synthesis-challenge.js";
import { createEmptyVerseQuest, parseVerseBank } from "../../src/abhidhammavatara/verse-quest-engine.js";
import { AvataraVerseQuestView } from "../../src/abhidhammavatara/verse-quest-view.js";
import { buildAvataraAnkiDeck, createEmptyAvataraAnkiState } from "../../src/abhidhammavatara/anki-engine.js";
import { AvataraAnkiView, type AvataraAnkiViewData } from "../../src/abhidhammavatara/anki-view.js";
import type { VerseItem, VerseQuestProgress } from "../../src/abhidhammavatara/verse-quest-types.js";

const read = (p: string) => JSON.parse(readFileSync(p, "utf-8")) as unknown;
const BANK = parseVerseBank(read("data/srs/abhidhammavatara_verses.json"))!;
const WORDS_RAW = read("data/srs/abhidhammavatara_words.json");
const SKELETON_RAW = read("data/srs/abhidhammavatara_skeleton.json");
const WORDS = parseWordGloss(WORDS_RAW)!;
const SK = parseSkeleton(SKELETON_RAW)!;
const verse = (n: number): VerseItem => BANK.find((v) => v.n === n)!;
const NOW = new Date(2026, 0, 10, 12, 0, 0).getTime();

describe("study aid data files", () => {
  it("hang every verse of chapters 1–24 on exactly one node of its own chapter", () => {
    const want = BANK.filter((v) => v.chapter >= 1 && v.chapter <= 24).map((v) => v.n);
    expect([...SK.verses.keys()].sort((a, b) => a - b)).toEqual(want);
    for (const n of want) {
      expect(SK.verses.get(n)!.node.split(".")[0]).toBe(`c${verse(n).chapter}`);
    }
    expect([...SK.roots.keys()].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24]);
  });

  it("only name Synthesis tiles that exist, and a verse's tiles sit in its group where it has one", () => {
    for (const node of SK.nodes.values()) for (const id of node.tiles) expect(PARAMATTHA_TILE_MAP.has(id)).toBe(true);
    for (const sv of SK.verses.values()) {
      for (const id of sv.tiles) expect(PARAMATTHA_TILE_MAP.has(id)).toBe(true);
      const group = groupNodeOf(SK, sv.node);
      if (group && sv.tiles.length) {
        // chapter 3's root holds all 52, so every named cetasika is inside some drawn group
        expect(sv.tiles.every((id) => group.tiles.includes(id) || SK.nodes.get("c3")!.tiles.includes(id))).toBe(true);
      }
    }
  });

  it("give every word of chapters 1–24 a meaning", () => {
    const missing: string[] = [];
    for (const v of BANK.filter((x) => x.chapter >= 1 && x.chapter <= 24)) {
      for (const line of v.lines) {
        for (const tok of tokenizeLine(line)) if (tok.word && !glossOf(WORDS, tok.text)) missing.push(`${v.n}:${tok.text}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("keep reviewed meanings for the structure words of verse 101", () => {
    expect(glossOf(WORDS, "ekūnavīsati")!.text.pt).toContain("20 − 1");
    expect(glossOf(WORDS, "Pañcuttarasate")!.text.en).toContain("100 + 5");
    expect(glossOf(WORDS, "ca")!.text.pt).toBe("e");
    expect(glossOf(WORDS, "sati")!.flag).toBe("t");
    // chapter 8: the spider simile reads "thread", not "scripture"
    expect(glossOf(WORDS, "suttaṃ")!.text.en).toBe("the thread");
  });
});

describe("skeleton engine", () => {
  it("rejects files of the wrong shape and broken links", () => {
    expect(parseWordGloss(null)).toBeNull();
    expect(parseWordGloss({ schemaVersion: 2, forms: {} })).toBeNull();
    expect(parseSkeleton({ schemaVersion: 1, nodes: [], verses: "x" })).toBeNull();
    const node = (id: string, parent: string | null) => ({ id, parent, pali: id, label: { pt: id, en: id, es: id } });
    expect(parseSkeleton({ schemaVersion: 1, nodes: [node("c1", null), node("c1.a", "c9")], verses: [] })).toBeNull();
    expect(parseSkeleton({ schemaVersion: 1, nodes: [node("x", null)], verses: [] })).toBeNull();
    expect(parseSkeleton({ schemaVersion: 1, nodes: [node("c1", null)], verses: [{ n: 8, node: "c2" }] })).toBeNull();
    expect(parseSkeleton({ schemaVersion: 1, nodes: [{ ...node("c1", null), tiles: [1] }], verses: [] })).toBeNull();
    expect(parseSkeleton({ schemaVersion: 1, nodes: [node("c1", null)], verses: [{ n: 8, node: "c1", cue: 3 }] })).toBeNull();
    expect(parseSkeleton({ schemaVersion: 1, nodes: [{ ...node("c1", null), label: { pt: "x" } }], verses: [] })).toBeNull();
  });

  it("skips malformed word entries but keeps the rest", () => {
    const map = parseWordGloss({ schemaVersion: 1, forms: { a: ["x", "y", "z", "d"], b: ["x"], c: ["x", "y", "z", "?"], d: [1, "y", "z", "d"] } })!;
    expect([...map.keys()]).toEqual(["a"]);
    expect(glossOf(map, "A")!.text.en).toBe("y");
    expect(glossOf(map, "q")).toBeNull();
  });

  it("walks from the chapter root to a node and finds the nearest group", () => {
    expect(nodePath(SK, "c3.sobs").map((n) => n.id)).toEqual(["c3", "c3.sob", "c3.sobs"]);
    expect(groupNodeOf(SK, "c3.sobs")!.tiles).toHaveLength(19);
    expect(groupNodeOf(SK, "c3.jh")!.id).toBe("c3");
    expect(groupNodeOf(SK, "c1.aku")).toBeNull();
    expect(nodePath(SK, "nope")).toEqual([]);
  });

  it("tokenizes a line into words and punctuation", () => {
    expect(tokenizeLine("Saddhā sati hirottappaṃ, alobhā;")).toEqual([
      { text: "Saddhā", word: true }, { text: " ", word: false }, { text: "sati", word: true }, { text: " ", word: false },
      { text: "hirottappaṃ", word: true }, { text: ", ", word: false }, { text: "alobhā", word: true }, { text: ";", word: false },
    ]);
  });
});

describe("reading view pieces", () => {
  const host = () => {
    const div = document.createElement("div");
    document.body.appendChild(div);
    return div;
  };
  afterEach(() => {
    document.body.innerHTML = "";
    localStorage.clear();
  });

  it("puts each meaning under its word and keeps punctuation on the word", () => {
    const div = host();
    div.innerHTML = interlinearHtml(verse(101), WORDS, "pt");
    const words = [...div.querySelectorAll<HTMLElement>("[data-rd-word]")];
    expect(words.map((w) => w.dataset.rdWord)).toEqual(
      ["Saddhā", "sati", "hirottappaṃ", "alobhādosamajjhatā", "Chaḷeva", "yugaḷā", "cāti", "dhammā", "ekūnavīsati"]
    );
    expect(words[2]!.querySelector(".av-rd-pali")!.textContent).toBe("hirottappaṃ,");
    expect(words[1]!.classList.contains("is-term")).toBe(true);
    expect(words[8]!.querySelector(".av-rd-gloss")!.textContent).toContain("20 − 1");
  });

  it("marks words without a meaning, and works with no word file at all", () => {
    const div = host();
    div.innerHTML = interlinearHtml(verse(101), null, "en");
    expect(div.querySelectorAll(".av-rd-w.is-none")).toHaveLength(9);
    const fake: VerseItem = { n: 9999, chapter: 9, lines: ["‘‘maggo’’ti x"], tr: { pt: "", en: "", es: "" } };
    div.innerHTML = interlinearHtml(fake, new Map() as WordGlossMap, "en");
    expect(div.querySelector(".av-rd-pali")!.textContent).toBe("‘‘maggo’’");
  });

  it("shows the path, the cue, the group with named tiles and the sibling verses", () => {
    const div = host();
    div.innerHTML = structureHtml(verse(101), SK, "en", true);
    expect(div.querySelector(".av-rd-path")!.textContent).toContain("Sobhanasādhāraṇa (19)");
    expect(div.querySelector(".av-rd-cue")!.textContent).toContain("7 + 6 × 2 = 19");
    expect(div.querySelectorAll(".av-rd-tile")).toHaveLength(19);
    expect(div.querySelectorAll(".av-rd-tile.is-named")).toHaveLength(19);
    expect(div.querySelector('[data-rd-goto="102"]')).not.toBeNull();
    // a verse with no group and no cue, and a verse outside the skeleton
    div.innerHTML = structureHtml(verse(29), SK, "pt", false);
    expect(div.querySelector(".av-rd-cue")).toBeNull();
    expect(div.querySelector(".av-rd-tiles")).toBeNull();
    expect(structureHtml(verse(1), SK, "pt", true)).toBe("");
    expect(structureHtml(verse(101), null, "pt", true)).toBe("");
  });

  it("draws the chapter tree with understood verses in green, or says the tree is not built", () => {
    const div = host();
    div.innerHTML = chapterTreeHtml(SK, 3, "es", (n) => n === 101);
    expect(div.querySelectorAll("[data-rd-goto]")).toHaveLength(38);
    expect(div.querySelector('[data-rd-goto="101"]')!.classList.contains("is-ok")).toBe(true);
    expect(chapterTreeHtml(SK, 0, "pt", () => false)).toContain(readingCopy("pt").noTree);
    div.innerHTML = chapterTreeHtml(SK, 5, "pt", () => false);
    expect(div.querySelectorAll("[data-rd-goto]")).toHaveLength(109);
    expect(chapterTreeHtml(null, 3, "en", () => false)).toContain(readingCopy("en").noTree);
  });

  it("toggles one meaning, all meanings, translations, and jumps to a verse", () => {
    const div = host();
    div.innerHTML = `
      <button data-rd-interlinear aria-pressed="false"></button><button data-rd-alltr aria-pressed="false"></button>
      <button data-rd-goto="101"></button><button data-rd-goto="5"></button>
      ${verseCardHtml(verse(101), { words: WORDS, skeleton: SK }, "pt", true, false)}`;
    wireReading(div);
    const word = div.querySelector<HTMLElement>("[data-rd-word]")!;
    word.click();
    expect(word.classList.contains("is-open")).toBe(true);
    div.querySelector<HTMLElement>("[data-rd-interlinear]")!.click();
    expect(div.classList.contains("is-interlinear")).toBe(true);
    expect(loadInterlinearPref()).toBe(true);
    div.querySelector<HTMLElement>("[data-rd-interlinear]")!.click();
    expect(loadInterlinearPref()).toBe(false);
    const tr = div.querySelector<HTMLElement>("[data-rd-trtext]")!;
    expect(tr.hidden).toBe(true);
    div.querySelector<HTMLElement>("[data-rd-tr]")!.click();
    expect(tr.hidden).toBe(false);
    div.querySelector<HTMLElement>("[data-rd-tr]")!.click();
    div.querySelector<HTMLElement>("[data-rd-alltr]")!.click();
    expect(tr.hidden).toBe(false);
    vi.useFakeTimers();
    div.querySelector<HTMLElement>('[data-rd-goto="101"]')!.click();
    const card = div.querySelector<HTMLElement>('[data-rd-verse="101"]')!;
    expect(card.classList.contains("is-flash")).toBe(true);
    vi.advanceTimersByTime(1500);
    expect(card.classList.contains("is-flash")).toBe(false);
    vi.useRealTimers();
    expect(() => div.querySelector<HTMLElement>('[data-rd-goto="5"]')!.click()).not.toThrow();
    expect(card.querySelector(".av-rd-ok")).not.toBeNull();
  });

  it("ignores a translation button whose text is missing", () => {
    const div = host();
    div.innerHTML = `<button data-rd-tr="7" aria-expanded="false"></button>`;
    wireReading(div);
    div.querySelector<HTMLElement>("[data-rd-tr]")!.click();
    expect(div.querySelector("[data-rd-tr]")!.getAttribute("aria-expanded")).toBe("false");
  });

  it("falls back to word-by-word on when storage throws", () => {
    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    expect(loadInterlinearPref()).toBe(true);
    spy.mockRestore();
    const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    const div = host();
    div.innerHTML = `<button data-rd-interlinear aria-pressed="false"></button>`;
    wireReading(div);
    expect(() => div.querySelector<HTMLElement>("[data-rd-interlinear]")!.click()).not.toThrow();
    set.mockRestore();
  });
});

describe("verse quest · read & understand", () => {
  let host: HTMLElement;
  let progress: VerseQuestProgress;
  let view: AvataraVerseQuestView;

  const mount = (aids?: { words: WordGlossMap | null; skeleton: Skeleton | null }) =>
    view.render(host, progress, "pt", { onUpdate: (n) => { progress = n; } }, {
      bank: BANK, loadFailed: false, chapterLabels: { 3: "3. Cetasikavibhāga" }, now: NOW, ...(aids ? { aids } : {}),
    });

  beforeEach(() => {
    document.body.innerHTML = "";
    host = document.createElement("div");
    document.body.appendChild(host);
    view = new AvataraVerseQuestView();
    progress = createEmptyVerseQuest(NOW);
    vi.spyOn(Math, "random").mockImplementation(mulberry32(3));
  });
  afterEach(() => vi.restoreAllMocks());

  it("opens a chapter for reading from the map, with its tree and every verse, and goes back", () => {
    mount({ words: WORDS, skeleton: SK });
    host.querySelector<HTMLElement>('[data-vq-read="3"]')!.click();
    expect(host.querySelector('[data-vq-reading="3"]')).not.toBeNull();
    expect(host.querySelectorAll("[data-rd-verse]")).toHaveLength(38);
    expect(host.querySelector(".av-rd-tree")).not.toBeNull();
    expect(host.textContent).not.toContain(readingCopy("pt").loadingAids);
    host.querySelector<HTMLElement>("[data-vq-back]")!.click();
    expect(host.querySelector("[data-vq-start]")).not.toBeNull();
  });

  it("says the aids are loading, then redraws the reading screen when they arrive", () => {
    mount();
    host.querySelector<HTMLElement>('[data-vq-read="3"]')!.click();
    expect(host.textContent).toContain(readingCopy("pt").loadingAids);
    const scroller = host.parentElement!;
    scroller.scrollTop = 40;
    view.setAids({ words: WORDS, skeleton: SK });
    expect(host.querySelector(".av-rd-tree")).not.toBeNull();
    // re-rendering through render() keeps the reading screen
    mount({ words: WORDS, skeleton: SK });
    expect(host.querySelector('[data-vq-reading="3"]')).not.toBeNull();
  });

  it("does not redraw the map or a running exercise when the aids arrive", () => {
    const fresh = new AvataraVerseQuestView();
    expect(() => fresh.setAids({ words: null, skeleton: null })).not.toThrow();
    mount();
    const before = host.innerHTML;
    view.setAids({ words: WORDS, skeleton: SK });
    expect(host.innerHTML).toBe(before);
  });

  it("trains the chapter from the reading screen", () => {
    mount({ words: WORDS, skeleton: SK });
    host.querySelector<HTMLElement>('[data-vq-read="3"]')!.click();
    host.querySelector<HTMLElement>('[data-vq-read-train="3"]')!.click();
    expect(host.querySelector("[data-vq-step]")).not.toBeNull();
    expect(host.querySelector("[data-vq-verse]")!.textContent).toMatch(/3\. Cetasikavibhāga/);
  });

  it("offers the structure and word-by-word view after an answer, only when aids are loaded", () => {
    mount();
    host.querySelector<HTMLElement>("[data-vq-start]")!.click();
    host.querySelector<HTMLElement>("[data-vq-giveup]")!.click();
    expect(host.querySelector("[data-vq-aids]")).toBeNull();
    mount({ words: WORDS, skeleton: SK });
    host.querySelector<HTMLElement>("[data-vq-next]")!.click();
    host.querySelector<HTMLElement>("[data-vq-giveup]")!.click();
    const aids = host.querySelector<HTMLElement>("[data-vq-aids]")!;
    expect(aids.querySelectorAll("[data-rd-word]").length).toBeGreaterThan(0);
  });
});

describe("Anki cards · stronger cues", () => {
  const deck = buildAvataraAnkiDeck(BANK);
  const data = (aids?: AvataraAnkiViewData["aids"]): AvataraAnkiViewData => ({
    deck, state: createEmptyAvataraAnkiState(NOW), lang: "pt", chapterInfo: new Map(), loadFailed: false, nowMs: NOW, aids,
  });
  const open = (aids?: AvataraAnkiViewData["aids"], chapter = 3) => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    new AvataraAnkiView().render(host, data(aids), { onUpdate: vi.fn() });
    host.querySelector<HTMLElement>(`[data-anki-start="${chapter}"]`)!.click();
    return host;
  };
  afterEach(() => { document.body.innerHTML = ""; });

  it("puts each word's meaning on the card and shows it under the word on tap or Enter", () => {
    const host = open({ words: WORDS, skeleton: SK });
    const words = [...host.querySelectorAll<HTMLElement>(".av-anki-pali .pali-word")];
    expect(words.every((w) => w.dataset.gloss)).toBe(true);
    words[0]!.click();
    expect(words[0]!.classList.contains("is-open")).toBe(true);
    const ev = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    words[1]!.dispatchEvent(ev);
    expect(words[1]!.classList.contains("is-open")).toBe(true);
    expect(ev.defaultPrevented).toBe(true);
  });

  it("shows the structure cue on the front and the full aids on the back", () => {
    const host = open({ words: WORDS, skeleton: SK });
    const front = host.querySelector<HTMLElement>("[data-anki-structure]")!;
    expect(front.querySelector(".av-anki-path")!.textContent).toMatch(/^Cetasikavibhāga › /);
    expect(host.querySelector("[data-anki-aids]")).toBeNull();
    host.querySelector<HTMLElement>("[data-anki-reveal]")!.click();
    const back = host.querySelector<HTMLElement>("[data-anki-aids]")!;
    expect(back.querySelectorAll("[data-rd-word]").length).toBeGreaterThan(0);
    expect(back.querySelector(".av-rd-structure")).not.toBeNull();
  });

  it("works as before without aids, and with words only outside the skeleton", () => {
    let host = open();
    expect(host.querySelector(".pali-word[data-gloss]")).toBeNull();
    expect(host.querySelector("[data-anki-structure]")).toBeNull();
    host.querySelector<HTMLElement>(".av-anki-pali .pali-word")!.click();
    expect(host.querySelector(".pali-word.is-open")).toBeNull();
    host.querySelector<HTMLElement>("[data-anki-reveal]")!.click();
    expect(host.querySelector("[data-anki-aids]")).toBeNull();
    host = open({ words: WORDS, skeleton: null }, 24);
    expect(host.querySelector("[data-anki-structure]")).toBeNull();
    host.querySelector<HTMLElement>("[data-anki-reveal]")!.click();
    expect(host.querySelector("[data-anki-aids] .av-rd-structure")).toBeNull();
  });
});
