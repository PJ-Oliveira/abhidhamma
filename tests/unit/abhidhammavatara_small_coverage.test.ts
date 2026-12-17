// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { getAvataraStrings } from "../../src/abhidhammavatara/i18n.js";
import { parseVerseBank, createEmptyVerseQuest } from "../../src/abhidhammavatara/verse-quest-engine.js";
import { AvataraVerseQuestView } from "../../src/abhidhammavatara/verse-quest-view.js";
import { initSelectionHandler } from "../../src/selection.js";
import type { AvataraLang } from "../../src/abhidhammavatara/types.js";

const BANK = parseVerseBank(JSON.parse(readFileSync("data/srs/abhidhammavatara_verses.json", "utf-8")))!;

describe("i18n fallback", () => {
  it("falls back to Portuguese for a language it does not know", () => {
    expect(getAvataraStrings("xx" as AvataraLang)).toBe(getAvataraStrings("pt"));
    expect(getAvataraStrings("en")).not.toBe(getAvataraStrings("pt"));
  });
});

describe("verse quest reading: the interlinear preference off", () => {
  afterEach(() => { document.body.innerHTML = ""; localStorage.clear(); });

  it("draws the reading screen without the interlinear class when the preference is off", () => {
    localStorage.setItem("av.read.interlinear", "0");
    const host = document.createElement("div");
    document.body.appendChild(host);
    const view = new AvataraVerseQuestView();
    view.render(host, createEmptyVerseQuest(Date.now()), "pt", { onUpdate: () => undefined }, {
      bank: BANK, loadFailed: false, chapterLabels: { 3: "3. X" }, now: Date.now(),
    });
    host.querySelector<HTMLElement>('[data-vq-read="3"]')!.click();
    const root = host.querySelector<HTMLElement>(".av-rd-root")!;
    expect(root.classList.contains("is-interlinear")).toBe(false);
  });
});

describe("selection on punctuation", () => {
  afterEach(() => { document.body.innerHTML = ""; });

  it("selects nothing when the tapped character is not a letter", () => {
    const container = document.createElement("div");
    container.innerHTML = `<div class="seg"><p>, , ,</p></div>`;
    document.body.appendChild(container);
    initSelectionHandler(container);
    container.querySelector("p")!.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, clientX: 1, clientY: 1 }));
    expect(window.getSelection()!.isCollapsed).toBe(true);
  });
});

describe("selection without a popover element", () => {
  afterEach(() => { document.body.innerHTML = ""; });

  it("selects a word normally when the page has no selection popover", () => {
    document.body.innerHTML = `<div class="seg"><p>Citta</p></div>`;
    const container = document.body;
    initSelectionHandler(container);
    const p = document.querySelector("p")!;
    const range = document.createRange();
    range.selectNodeContents(p);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    p.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, clientX: 5, clientY: 5 }));
    expect(document.getElementById("selection-popover")).toBeNull();
  });
});
