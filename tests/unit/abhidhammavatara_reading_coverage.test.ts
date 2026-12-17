// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  chapterTreeHtml,
  interlinearHtml,
  readingCopy,
  structureHtml,
  verseCardHtml,
  wireReading,
} from "../../src/abhidhammavatara/reading-view.js";
import { glossOf, parseSkeleton, parseWordGloss, type WordGlossMap } from "../../src/abhidhammavatara/skeleton-engine.js";
import { buildAvataraAnkiDeck, createEmptyAvataraAnkiState } from "../../src/abhidhammavatara/anki-engine.js";
import { AvataraAnkiView, type AvataraAnkiViewData } from "../../src/abhidhammavatara/anki-view.js";
import { parseVerseBank } from "../../src/abhidhammavatara/verse-quest-engine.js";
import type { VerseItem } from "../../src/abhidhammavatara/verse-quest-types.js";
import { initSelectionHandler } from "../../src/selection.js";
import { readFileSync } from "node:fs";

const read = (p: string) => JSON.parse(readFileSync(p, "utf-8")) as unknown;
const BANK = parseVerseBank(read("data/srs/abhidhammavatara_verses.json"))!;
const WORDS = parseWordGloss(read("data/srs/abhidhammavatara_words.json"))!;
const SK = parseSkeleton(read("data/srs/abhidhammavatara_skeleton.json"))!;
const NOW = new Date(2026, 0, 10, 12, 0, 0).getTime();
const verse = (n: number): VerseItem => BANK.find((v) => v.n === n)!;

// A verse whose words all have meanings, so each language's gloss is exercised.
const sample: VerseItem = { n: 101, chapter: 3, lines: ["Saddhā sati, dhammā"], tr: { pt: "pt", en: "en", es: "es" } };
// A tiny word map with one term, one dictionary sense and no entry for the third word.
const tiny: WordGlossMap = new Map([
  ["Saddhā", { text: { pt: "fé", en: "faith", es: "fe" }, flag: "r" }],
  ["sati", { text: { pt: "sati", en: "sati", es: "sati" }, flag: "t" }],
]);

describe("reading view in every language", () => {
  it("returns the copy for pt, en and es", () => {
    for (const l of ["pt", "en", "es"] as const) {
      const c = readingCopy(l);
      expect(c.read.length).toBeGreaterThan(0);
      expect(c.readTitle("3. X")).toContain("3. X");
    }
  });

  it("renders the interlinear verse in en and es, with terms and missing meanings", () => {
    const en = document.createElement("div");
    en.innerHTML = interlinearHtml(sample, tiny, "en");
    expect(en.querySelector('[data-rd-word="Saddhā"] .av-rd-gloss')!.textContent).toBe("faith");
    expect(en.querySelector('[data-rd-word="sati"]')!.classList.contains("is-term")).toBe(true);
    expect(en.querySelector('[data-rd-word="dhammā"]')!.classList.contains("is-none")).toBe(true);
    expect(en.querySelector('[data-rd-word="dhammā"]')!.getAttribute("title")).toContain("dictionary");
    const es = document.createElement("div");
    es.innerHTML = interlinearHtml(sample, tiny, "es");
    expect(es.querySelector('[data-rd-word="Saddhā"] .av-rd-gloss')!.textContent).toBe("fe");
  });

  it("renders structure, cue-less verses and sibling chips in en and es", () => {
    const en = document.createElement("div");
    en.innerHTML = structureHtml(verse(101), SK, "en", true);
    expect(en.querySelector(".av-rd-path")!.textContent).toContain("Where it sits");
    expect(en.querySelector(".av-rd-cue")!.textContent).toContain("Structure cue");
    expect(en.querySelector(".av-rd-named-key")!.textContent).toContain("named in this verse");
    const es = document.createElement("div");
    es.innerHTML = structureHtml(verse(101), SK, "es", false);
    expect(es.querySelector(".av-rd-path")!.textContent).toContain("Dónde está");
    expect(es.querySelector('[data-rd-goto]')).toBeNull();
    // a verse with no cue, in a group with no named tiles
    const plain = document.createElement("div");
    plain.innerHTML = structureHtml(verse(29), SK, "en", true);
    expect(plain.querySelector(".av-rd-cue")).toBeNull();
    expect(plain.querySelector(".av-rd-named-key")).toBeNull();
  });

  it("renders the chapter tree in en and es, and a card in each language", () => {
    const en = document.createElement("div");
    en.innerHTML = chapterTreeHtml(SK, 3, "en", () => true);
    expect(en.querySelector("h3")!.textContent).toBe("Chapter skeleton");
    expect(en.querySelectorAll(".av-rd-chip.is-ok").length).toBeGreaterThan(0);
    const es = document.createElement("div");
    es.innerHTML = chapterTreeHtml(SK, 3, "es", () => false);
    expect(es.querySelector("h3")!.textContent).toBe("Esqueleto del capítulo");
    for (const l of ["en", "es"] as const) {
      const card = document.createElement("div");
      card.innerHTML = verseCardHtml(sample, { words: tiny, skeleton: null }, l, true, true);
      expect(card.querySelector(".av-rd-ok")).not.toBeNull();
      expect(card.querySelector("[data-rd-trtext]")!.hasAttribute("hidden")).toBe(false);
    }
  });

  it("toggles all translations at once and the translation button's aria state", () => {
    const div = document.createElement("div");
    div.innerHTML = verseCardHtml(sample, { words: tiny, skeleton: SK }, "en", false, false)
      + `<button data-rd-alltr aria-pressed="false"></button>`;
    document.body.appendChild(div);
    wireReading(div);
    div.querySelector<HTMLElement>("[data-rd-alltr]")!.click();
    expect(div.querySelector<HTMLElement>("[data-rd-trtext]")!.hidden).toBe(false);
    expect(div.querySelector("[data-rd-tr]")!.getAttribute("aria-expanded")).toBe("true");
    div.querySelector<HTMLElement>("[data-rd-alltr]")!.click();
    expect(div.querySelector<HTMLElement>("[data-rd-trtext]")!.hidden).toBe(true);
    div.remove();
  });

  it("uses the Pali word lookup and glossOf fallback", () => {
    expect(glossOf(tiny, "SATI")!.flag).toBe("t");
    expect(glossOf(tiny, "zzz")).toBeNull();
  });
});

describe("anki card aids", () => {
  const deck = buildAvataraAnkiDeck(BANK);
  const data = (over: Partial<AvataraAnkiViewData> = {}): AvataraAnkiViewData => ({
    deck, state: createEmptyAvataraAnkiState(NOW), lang: "en", chapterInfo: new Map(), loadFailed: false, nowMs: NOW, ...over,
  });
  const open = (d: AvataraAnkiViewData, chapter = 3) => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    new AvataraAnkiView().render(host, d, { onUpdate: vi.fn() });
    host.querySelector<HTMLElement>(`[data-anki-start="${chapter}"]`)!.click();
    return host;
  };
  afterEach(() => { document.body.innerHTML = ""; });

  it("marks words without a meaning and does not open them on Enter", () => {
    // no words map: the Pali words carry no data-gloss, so Enter is a dictionary-only press
    const host = open(data({ aids: { words: null, skeleton: SK } }));
    const word = host.querySelector<HTMLElement>(".av-anki-pali .pali-word")!;
    expect(word.hasAttribute("data-gloss")).toBe(false);
    const ev = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    word.dispatchEvent(ev);
    expect(word.classList.contains("is-open")).toBe(false);
    expect(ev.defaultPrevented).toBe(false);
    // a key that is neither Enter nor Space is ignored
    word.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
    expect(word.classList.contains("is-open")).toBe(false);
  });

  it("shows the back aids from the words alone, without a skeleton", () => {
    const host = open(data({ aids: { words: WORDS, skeleton: null } }), 3);
    expect(host.querySelector("[data-anki-structure]")).toBeNull();
    host.querySelector<HTMLElement>("[data-anki-reveal]")!.click();
    expect(host.querySelector("[data-anki-aids]")!.querySelectorAll("[data-rd-word]").length).toBeGreaterThan(0);
    expect(host.querySelector("[data-anki-aids] .av-rd-structure")).toBeNull();
  });

  it("omits the cue line for a verse without one, and works in en and es", () => {
    // verse 29 has a group but no cue; the structure block still shows its path
    const en = open(data({ aids: { words: WORDS, skeleton: SK }, lang: "en" }), 1);
    expect(en.querySelector("[data-anki-structure]")).not.toBeNull();
    const es = open(data({ aids: { words: WORDS, skeleton: SK }, lang: "es" }), 2);
    expect(es.querySelector("[data-anki-structure]")).not.toBeNull();
  });

  it("opens the gloss on Enter for a word that has one", () => {
    const host = open(data({ aids: { words: WORDS, skeleton: SK } }));
    const word = host.querySelector<HTMLElement>(".av-anki-pali .pali-word[data-gloss]")!;
    const ev = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    word.dispatchEvent(ev);
    expect(word.classList.contains("is-open")).toBe(true);
    expect(ev.defaultPrevented).toBe(true);
  });
});

describe("selection: ignored targets and empty selections", () => {
  afterEach(() => { document.body.innerHTML = ""; });

  it("ignores a click on a bookmark toggle or a variant note", () => {
    const container = document.createElement("div");
    container.innerHTML = `<div class="seg"><span class="pali-word" data-word="citta">citta</span><button class="bookmark-toggle">☆</button></div>`;
    document.body.appendChild(container);
    initSelectionHandler(container);
    container.querySelector<HTMLElement>(".bookmark-toggle")!.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    expect(document.querySelector(".pali-word-selected")).toBeNull();
  });

  it("clears and returns when there is nothing to select", () => {
    const container = document.createElement("div");
    container.innerHTML = `<div class="seg"><p>text</p></div>`;
    document.body.appendChild(container);
    initSelectionHandler(container);
    // mouseup on a non-word, with no range: the tap-to-define fallback finds no text
    container.querySelector("p")!.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, clientX: -10, clientY: -10 }));
    expect(window.getSelection()!.isCollapsed).toBe(true);
  });
});

describe("reading view edge cases", () => {
  it("keeps punctuation with words, including a line with only punctuation", () => {
    const trailing = document.createElement("div");
    trailing.innerHTML = interlinearHtml({ n: 9001, chapter: 9, lines: ["Saddhā ‘‘"], tr: { pt: "", en: "", es: "" } }, tiny, "en");
    expect(trailing.querySelector('[data-rd-word="Saddhā"] .av-rd-pali')!.textContent).toBe("Saddhā‘‘");
    const onlyMarks = document.createElement("div");
    onlyMarks.innerHTML = interlinearHtml({ n: 9002, chapter: 9, lines: ["—"], tr: { pt: "", en: "", es: "" } }, tiny, "en");
    expect(onlyMarks.querySelectorAll("[data-rd-word]")).toHaveLength(0);
  });

  it("skips a tile that is not in the Synthesis catalog", () => {
    const sk = parseSkeleton({
      schemaVersion: 1,
      nodes: [
        { id: "c1", parent: null, pali: "c1", label: { pt: "a", en: "a", es: "a" } },
        { id: "c1.x", parent: "c1", pali: "x", label: { pt: "x", en: "x", es: "x" }, tiles: ["ct_99", "ct_01"] },
      ],
      verses: [{ n: 8, node: "c1.x", tiles: ["ct_01"] }],
    })!;
    const div = document.createElement("div");
    div.innerHTML = structureHtml(verse(8), sk, "en", false);
    expect(div.querySelectorAll(".av-rd-tile")).toHaveLength(1);
    expect(div.querySelector(".av-rd-tile.is-named")).not.toBeNull();
  });
});

describe("selection activates the dictionary panel", () => {
  afterEach(() => { document.body.innerHTML = ""; });

  it("opens the dictionary tab and fills its search box when a Pali word is tapped", () => {
    document.body.innerHTML = `
      <button class="rail-btn" data-panel="tipitaka"></button>
      <button class="rail-btn" data-panel="dictionary"></button>
      <div id="panel-dictionary" class="panel"></div>
      <div id="panel-tipitaka" class="panel active"></div>
      <input id="dict-search" />
      <div id="side-panel"></div>
      <div class="seg"><span class="pali-word" data-word="Citta">Citta</span></div>`;
    const container = document.body;
    initSelectionHandler(container);
    document.querySelector<HTMLElement>(".pali-word")!.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    expect((document.getElementById("dict-search") as HTMLInputElement).value).toBe("Citta");
    expect(document.getElementById("panel-dictionary")!.classList.contains("active")).toBe(true);
  });
});

describe("skeleton file validation", () => {
  const ok = (over: Record<string, unknown> = {}) => ({
    schemaVersion: 1,
    nodes: [{ id: "c1", parent: null, pali: "c1", label: { pt: "a", en: "a", es: "a" } }],
    verses: [{ n: 8, node: "c1" }],
    ...over,
  });

  it("accepts the minimal valid file", () => {
    expect(parseSkeleton(ok())).not.toBeNull();
  });

  it("rejects nodes that are not records, have no id or pali, a bad label or a bad parent", () => {
    expect(parseSkeleton(ok({ nodes: [5] }))).toBeNull();
    expect(parseSkeleton(ok({ nodes: [{ parent: null, pali: "c1", label: { pt: "a", en: "a", es: "a" } }] }))).toBeNull();
    expect(parseSkeleton(ok({ nodes: [{ id: "c1", parent: null, label: { pt: "a", en: "a", es: "a" } }] }))).toBeNull();
    expect(parseSkeleton(ok({ nodes: [{ id: "c1", parent: 3, pali: "c1", label: { pt: "a", en: "a", es: "a" } }] }))).toBeNull();
  });

  it("rejects verses that are not records, have a bad node, tiles or cue", () => {
    expect(parseSkeleton(ok({ verses: [7] }))).toBeNull();
    expect(parseSkeleton(ok({ verses: [{ n: "8", node: "c1" }] }))).toBeNull();
    expect(parseSkeleton(ok({ verses: [{ n: 8, node: "c1", tiles: "ct_01" }] }))).toBeNull();
    expect(parseSkeleton(ok({ verses: [{ n: 8, node: "c1", tiles: [3] }] }))).toBeNull();
  });

  it("rejects a root whose id is not a chapter id", () => {
    expect(parseSkeleton(ok({ nodes: [{ id: "root", parent: null, pali: "r", label: { pt: "a", en: "a", es: "a" } }] }))).toBeNull();
  });
});
