// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { AvataraSynthesisView } from "../../src/abhidhammavatara/synthesis-view.js";
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  clampToBoard,
  createEmptySynthesisProgress,
  findFreeSpawnSlot,
  TILE_HEIGHT,
  TILE_WIDTH,
} from "../../src/abhidhammavatara/synthesis-engine.js";
import type { AvataraSynthesisProgress } from "../../src/abhidhammavatara/synthesis-types.js";
import type { AvataraLang } from "../../src/abhidhammavatara/types.js";

class Harness {
  readonly view = new AvataraSynthesisView();
  readonly root = document.createElement("div");
  progress: AvataraSynthesisProgress = createEmptySynthesisProgress();
  lang: AvataraLang = "en";
  readonly updates: AvataraSynthesisProgress[] = [];
  constructor() {
    document.body.innerHTML = "";
    document.body.appendChild(this.root);
    this.draw();
  }
  readonly cb = {
    onUpdateSynthesis: (n: AvataraSynthesisProgress) => {
      this.updates.push(n);
      this.progress = n;
      this.draw();
    },
  };
  draw(): void {
    this.view.render(this.root, this.progress, this.lang, this.cb);
  }
  q<T extends HTMLElement>(sel: string): T {
    const el = this.root.querySelector<T>(sel);
    if (!el) throw new Error(`missing ${sel}`);
    return el;
  }
  qa(sel: string): HTMLElement[] {
    return [...this.root.querySelectorAll<HTMLElement>(sel)];
  }
  add(tileId: string): void {
    this.q<HTMLButtonElement>(`[data-add-tile="${tileId}"]`).click();
  }
}

function ptr(type: string, x: number, y: number): Event {
  const e = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(e, { clientX: x, clientY: y, pointerId: 1 });
  return e;
}

function place(h: Harness, tiles: { tileId: string; x: number; y: number }[]): void {
  h.progress = {
    ...h.progress,
    placedTiles: tiles.map((t, i) => ({ instanceId: `inst_${i + 1}`, ...t })),
  };
  h.draw();
}

describe("Synthesis view — four-border panel on canvas (feature request)", () => {
  let h: Harness;
  beforeEach(() => {
    h = new Harness();
  });

  it("shows no panel while the selected block is not on the canvas", () => {
    expect(h.root.querySelector("[data-synth-edge-panel]")).toBeNull();
    expect(h.root.querySelector(".av-synth-edge-panel-toggle")).toBeNull();
  });

  it("lists Lakkhaṇa/Rasa/Paccupaṭṭhāna/Padaṭṭhāna in full once the block is placed", () => {
    h.add("nb_01");
    const panel = h.q("[data-synth-edge-panel]");
    expect(panel.dataset.cat).toBe("nibbana");
    expect(panel.closest("[data-synth-viewport]")).toBeNull(); // never overlays the blocks
    expect(panel.previousElementSibling?.matches("[data-synth-viewport]")).toBe(true);
    for (const side of ["top", "right", "bottom", "left"]) {
      expect(panel.querySelector(`[data-edge-row="${side}"]`)).not.toBeNull();
    }
    const text = panel.textContent ?? "";
    expect(text).toContain("Right Border — Rasa (Function)");
    expect(text).toContain("Top Border — Lakkhaṇa (Characteristic)");
    expect(text).toContain("Bottom Border — Paccupaṭṭhāna (Manifestation)");
    expect(text).toContain("Left Border — Padaṭṭhāna (Proximate Cause)");
    expect(text).not.toContain("…");
  });

  it.each([
    ["pt", "Borda Direita — Rasa (Função)"],
    ["en", "Right Border — Rasa (Function)"],
    ["es", "Borde Derecho"],
  ] as const)("is localised (%s)", (lang, needle) => {
    h.lang = lang;
    h.draw();
    h.add("ct_01");
    expect(h.q("[data-synth-edge-panel]").textContent).toContain(needle);
  });

  it("hides and re-shows the panel, preserving state across renders", () => {
    h.add("nb_01");
    h.q('[data-synth-action="toggle-edge-panel"]').click();
    expect(h.root.querySelector("[data-synth-edge-panel]")).toBeNull();
    const reopen = h.q<HTMLButtonElement>(".av-synth-edge-panel-toggle.is-collapsed");
    expect(reopen.getAttribute("aria-expanded")).toBe("false");
    expect(reopen.textContent).toContain("NB-01");
    reopen.click();
    expect(h.root.querySelector("[data-synth-edge-panel]")).not.toBeNull();
  });

  it("follows the selection: clicking another placed block swaps the panel content", () => {
    place(h, [
      { tileId: "nb_01", x: 40, y: 40 },
      { tileId: "ct_01", x: 400, y: 40 },
    ]);
    h.view.render(h.root, h.progress, "en", h.cb);
    const second = h.qa(".av-tile")[1]!;
    second.dispatchEvent(ptr("pointerdown", 0, 0));
    second.dispatchEvent(ptr("pointerup", 0, 0));
    expect(h.q("[data-synth-edge-panel]").textContent).toContain("CT-PH");
  });

  it("shows the sabhāva line and the inspector title", () => {
    h.add("nb_01");
    expect(h.q(".av-synth-edge-panel-sabhava").textContent?.length).toBeGreaterThan(5);
    expect(h.q(".av-synth-insp-title").textContent).toContain("Avinibbhoga");
  });

  it("does not start a pan when interacting with the panel", () => {
    h.add("nb_01");
    const before = h.q("[data-synth-board]").style.transform;
    h.q("[data-synth-edge-panel]").dispatchEvent(ptr("pointerdown", 10, 10));
    h.q("[data-synth-viewport]").dispatchEvent(ptr("pointermove", 90, 90));
    expect(h.q("[data-synth-board]").style.transform).toBe(before);
  });
});

describe("Synthesis view — tile content never loses information silently", () => {
  it("renders pali name, gloss, code and every edge label; full text is in tooltips", () => {
    const h = new Harness();
    h.add("nb_01");
    const tile = h.q(".av-tile");
    expect(tile.querySelector(".av-tile-pali")?.textContent).toContain("Nibbāna");
    expect(tile.querySelector(".av-tile-gloss")?.textContent).toContain("Unconditioned Ultimate Reality");
    expect(tile.querySelector(".av-tile-code")?.textContent).toBe("NB-01");
    expect(tile.querySelector(".av-tile-core")?.getAttribute("title")).toBeTruthy();
    for (const side of ["top", "right", "bottom", "left"]) {
      const edge = tile.querySelector(`.av-tile-edge-${side}`)!;
      expect(edge.getAttribute("title")).toBeTruthy();
      expect(edge.textContent?.trim().length).toBeGreaterThan(2);
    }
    expect(tile.querySelector(".av-tile-lakkhana")).toBeNull();
  });
});

describe("Synthesis CSS contract (responsiveness + wider canvas)", () => {
  const css = readFileSync("css/style.css", "utf-8");
  it("lets the synthesis workspace use the full width (canvas grows to the left)", () => {
    expect(css).toMatch(/\.av-workspace\.is-wide\s*\{[^}]*max-width:\s*none/);
    expect(css).not.toMatch(/\.av-workspace\.is-wide\s*\{[^}]*max-width:\s*1400px/);
  });
  it("gives the inventory a fluid width and the viewport a fluid height", () => {
    expect(css).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)\s*clamp\(/);
    expect(css).toMatch(/\.av-synth-viewport\s*\{[^}]*height:\s*clamp\(/);
  });
  it("wraps tile glosses instead of one-line ellipsis and stops flex-shrink clipping", () => {
    const gloss = css.match(/\.av-tile-gloss\s*\{[^}]*\}/)![0];
    expect(gloss).not.toContain("white-space: nowrap");
    expect(gloss).toContain("-webkit-line-clamp");
    expect(css).toMatch(/\.av-tile-core > \*\s*\{[^}]*flex:\s*0 0 auto/);
  });
  it("edge panel is in normal flow (never covers the blocks) and the phone inventory list cannot spill out of its card", () => {
    expect(css).toMatch(/\.av-synth-edge-panel\s*\{[^}]*position:\s*static/);
    expect(css).toMatch(/@media \(max-width: 980px\)[\s\S]*\.av-synth-catalog-list\s*\{[^}]*min-height:\s*0[^}]*max-height:\s*460px/);
  });
  it("collapses the edge panel to one column on narrow screens", () => {
    expect(css).toMatch(/@media \(max-width: 700px\)[\s\S]*\.av-synth-edge-panel-grid[\s\S]*minmax\(0, 1fr\)/);
  });
});

describe("Synthesis view — spawn slot / board clamping (bug fixes)", () => {
  it("'+ Canvas' never stacks a new block on top of an existing one after a removal", () => {
    const h = new Harness();
    h.add("ct_01");
    h.add("ct_02");
    h.add("ct_03");
    h.q<HTMLButtonElement>('[data-remove-instance="inst_1"]').click();
    h.add("ct_04"); // old logic reused slot #3 (occupied by inst_3)
    const pos = h.progress.placedTiles.map((t) => `${t.x},${t.y}`);
    expect(new Set(pos).size).toBe(pos.length);
  });

  it("spawns inside the visible area after panning", () => {
    const h = new Harness();
    const vp = h.q("[data-synth-viewport]");
    vp.dispatchEvent(ptr("pointerdown", 500, 500));
    vp.dispatchEvent(ptr("pointermove", 200, 450)); // pan by (-300, -50)
    vp.dispatchEvent(ptr("pointerup", 200, 450));
    h.add("ct_01");
    const t = h.progress.placedTiles[0]!;
    expect(t.x).toBeGreaterThan(250);
  });

  it("auto-fits the zoom on a narrow canvas so a whole block is visible (never below 65%)", () => {
    const h = new Harness();
    const vp = h.q("[data-synth-viewport]");
    Object.defineProperty(vp, "clientWidth", { configurable: true, get: () => 224 });
    h.q('[data-add-tile="ct_01"]').click();
    expect(h.q(".av-synth-zoom-lbl").textContent).toBe("88%");
    // wide canvas: zoom untouched
    const h2 = new Harness();
    Object.defineProperty(h2.q("[data-synth-viewport]"), "clientWidth", { configurable: true, get: () => 1200 });
    h2.q('[data-add-tile="ct_01"]').click();
    expect(h2.q(".av-synth-zoom-lbl").textContent).toBe("100%");
    // absurdly narrow: floor at 65%
    const h3 = new Harness();
    Object.defineProperty(h3.q("[data-synth-viewport]"), "clientWidth", { configurable: true, get: () => 50 });
    h3.q('[data-add-tile="ct_01"]').click();
    expect(h3.q(".av-synth-zoom-lbl").textContent).toBe("65%");
  });

  it("clampToBoard keeps tiles inside the board", () => {
    expect(clampToBoard(-50, -9)).toEqual({ x: 0, y: 0 });
    expect(clampToBoard(99999, 99999)).toEqual({ x: BOARD_WIDTH - TILE_WIDTH, y: BOARD_HEIGHT - TILE_HEIGHT });
    expect(clampToBoard(12.4, 33.6)).toEqual({ x: 12, y: 34 });
  });

  it("drops far outside the board are clamped, never lost", () => {
    const h = new Harness();
    const vp = h.q("[data-synth-viewport]");
    const drop = new Event("drop", { bubbles: true, cancelable: true });
    Object.assign(drop, {
      clientX: -5000,
      clientY: -5000,
      dataTransfer: { getData: () => "ct_01" },
    });
    vp.dispatchEvent(drop);
    expect(h.progress.placedTiles[0]).toMatchObject({ x: 0, y: 0 });
  });

  it("findFreeSpawnSlot falls back to the origin when the board is saturated", () => {
    const full = Array.from({ length: 300 }, (_, i) => ({
      instanceId: `f${i}`,
      tileId: "ct_01",
      x: 0,
      y: 0,
    }));
    full.push(
      ...Array.from({ length: 40 }, (_, i) => ({ instanceId: `g${i}`, tileId: "ct_01", x: (i % 9) * 260, y: Math.floor(i / 9) * 200 }))
    );
    const slot = findFreeSpawnSlot(
      [{ instanceId: "z", tileId: "ct_01", x: 0, y: 0 }],
      0,
      0
    );
    expect(slot.x).toBeGreaterThan(0);
    const sat: typeof full = [];
    for (let x = 0; x <= BOARD_WIDTH; x += 100) for (let y = 0; y <= BOARD_HEIGHT; y += 100) sat.push({ instanceId: `s${x}_${y}`, tileId: "ct_01", x, y });
    expect(findFreeSpawnSlot(sat, 10, 10)).toEqual(clampToBoard(10, 10));
  });
});

function key(el: Element, k: string, extra: Record<string, unknown> = {}): KeyboardEvent {
  const e = new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...extra });
  el.dispatchEvent(e);
  return e;
}

describe("Synthesis view — keyboard & screen-reader operation (WCAG 2.1.1 / 4.1.2)", () => {
  let h: Harness;
  beforeEach(() => {
    h = new Harness();
    document.body.appendChild(h.root); // attached, so focus() works
  });

  it("blocks, inventory cards and the canvas are focusable and labelled", () => {
    h.add("nb_01");
    const tile = h.q(".av-tile");
    expect(tile.tabIndex).toBe(0);
    expect(tile.getAttribute("role")).toBe("group");
    expect(tile.getAttribute("aria-label")).toContain("NB-01");
    expect(h.q("[data-synth-viewport]").getAttribute("role")).toBe("region");
    expect(h.q("[data-synth-viewport]").tabIndex).toBe(0);
    expect(h.q("[data-inv-tile-id]").getAttribute("aria-label")).toContain("CK-MK1");
    expect(h.q(".av-synth-kbd-hint").textContent).toContain("Keyboard");
  });

  it.each([["pt", "Teclado"], ["es", "Teclado"], ["en", "Keyboard"]] as const)("hint localised (%s)", (l, w) => {
    h.lang = l;
    h.draw();
    expect(h.q(".av-synth-kbd-hint").textContent).toContain(w);
    h.add("nb_01");
    expect(h.q(".av-tile").getAttribute("aria-label")).toMatch(/NB-01/);
  });

  it("arrow keys move the focused block by 24px, Shift by one block, and keep focus", () => {
    place(h, [{ tileId: "ct_01", x: 600, y: 600 }]);
    let tile = h.q(".av-tile");
    tile.focus();
    expect(key(tile, "ArrowRight").defaultPrevented).toBe(true);
    expect(h.progress.placedTiles[0]).toMatchObject({ x: 624, y: 600 });
    tile = h.q(".av-tile");
    expect(document.activeElement).toBe(tile);
    key(tile, "ArrowDown");
    key(h.q(".av-tile"), "ArrowLeft");
    key(h.q(".av-tile"), "ArrowUp");
    expect(h.progress.placedTiles[0]).toMatchObject({ x: 600, y: 600 });
    key(h.q(".av-tile"), "ArrowRight", { shiftKey: true });
    expect(h.progress.placedTiles[0]).toMatchObject({ x: 600 + TILE_WIDTH, y: 600 });
    key(h.q(".av-tile"), "ArrowDown", { shiftKey: true });
    expect(h.progress.placedTiles[0]!.y).toBe(600 + TILE_HEIGHT);
  });

  it("keyboard can complete a valid bond (Shift+Arrow next to an anchor)", () => {
    place(h, [
      { tileId: "ci_01", x: 600, y: 600 },
      { tileId: "ct_01", x: 600 + TILE_WIDTH + 24, y: 600 },
    ]);
    const tile = h.qa(".av-tile")[1]!;
    key(tile, "ArrowLeft"); // → x = 600 + TILE_WIDTH, snapped
    expect(h.progress.validBondsFormed).toBe(1);
    expect(h.root.querySelector(".av-tile-edge.is-bonded")).not.toBeNull();
  });

  it("Enter / Space select the block and open its panel; Delete / Backspace remove it", () => {
    place(h, [
      { tileId: "ct_01", x: 20, y: 20 },
      { tileId: "ct_02", x: 500, y: 20 },
    ]);
    let second = h.qa(".av-tile")[1]!;
    second.focus();
    expect(key(second, "Enter").defaultPrevented).toBe(true);
    expect(h.q("[data-synth-edge-panel]").textContent).toContain("CT-VD");
    second = h.qa(".av-tile")[1]!;
    expect(document.activeElement).toBe(second);
    key(second, " ");
    key(second, "Delete");
    expect(h.progress.placedTiles).toHaveLength(1);
    key(h.q(".av-tile"), "Backspace");
    expect(h.progress.placedTiles).toHaveLength(0);
  });

  it("other keys and keys from inner controls are ignored", () => {
    place(h, [{ tileId: "ct_01", x: 20, y: 20 }]);
    const n = h.updates.length;
    const tile = h.q(".av-tile");
    expect(key(tile, "a").defaultPrevented).toBe(false);
    key(h.q("[data-remove-instance]"), "ArrowRight"); // bubbles from the × button
    expect(h.updates.length).toBe(n);
    // unknown record
    tile.dataset.instanceId = "ghost";
    key(tile, "ArrowRight");
    expect(h.updates.length).toBe(n);
  });

  it("inventory cards: Enter / Space inspect, other keys and inner button keys do not", () => {
    const card = h.q('[data-inv-tile-id="ct_05"]');
    card.focus();
    expect(key(card, "Enter").defaultPrevented).toBe(true);
    expect(h.q(".av-synth-inspector").textContent).toContain("CT-EK");
    expect(document.activeElement?.getAttribute("data-inv-tile-id")).toBe("ct_05");
    key(h.q('[data-inv-tile-id="ct_06"]'), " ");
    expect(h.q(".av-synth-inspector").textContent).toContain("CT-JV");
    expect(key(h.q('[data-inv-tile-id="ct_07"]'), "x").defaultPrevented).toBe(false);
    key(h.q('[data-inv-tile-id="ct_07"] [data-add-tile]'), "Enter");
    expect(h.progress.placedTiles).toHaveLength(0);
  });

  it("arrow keys pan the focused canvas; ignored from children or other keys", () => {
    const vp = h.q("[data-synth-viewport]");
    key(vp, "ArrowLeft");
    key(vp, "ArrowUp");
    expect(h.q("[data-synth-board]").style.transform).toContain("translate(84px, 84px)");
    key(vp, "ArrowRight");
    key(vp, "ArrowDown");
    expect(h.q("[data-synth-board]").style.transform).toContain("translate(24px, 24px)");
    expect(key(vp, "x").defaultPrevented).toBe(false);
    place(h, [{ tileId: "ct_01", x: 20, y: 20 }]);
    key(h.q(".av-tile"), "ArrowLeft"); // from a child: moves the block, not the view
    expect(h.q("[data-synth-board]").style.transform).toContain("translate(24px, 24px)");
  });

  it("focus rings are defined in CSS", () => {
    const css = readFileSync("css/style.css", "utf-8");
    expect(css).toMatch(/\.av-tile:focus-visible[\s\S]*?outline:\s*3px/);
  });
});

describe("Synthesis view — full interaction coverage", () => {
  let h: Harness;
  beforeEach(() => {
    h = new Harness();
  });

  it("renders empty hint, disabled clear button and zero stats", () => {
    expect(h.root.querySelector(".av-synth-empty-hint")).not.toBeNull();
    expect(h.q<HTMLButtonElement>('[data-synth-action="clear-board"]').disabled).toBe(true);
    expect(h.q(".av-synth-feedback").classList.contains("is-idle")).toBe(true);
    expect(h.q(".av-synth-stats").textContent).toContain("0/13");
  });

  it("cascading filters + search (with caret restore) and empty result", () => {
    const cat = h.q<HTMLSelectElement>("[data-synth-cat]");
    cat.value = "cetasika";
    cat.dispatchEvent(new Event("change", { bubbles: true }));
    expect(h.q(".av-synth-inv-count").textContent).toContain("52");

    const div = h.q<HTMLSelectElement>("[data-synth-div]");
    const firstDiv = [...div.options].find((o) => o.value !== "all")!;
    div.value = firstDiv.value;
    div.dispatchEvent(new Event("change", { bubbles: true }));

    const sub = h.q<HTMLSelectElement>("[data-synth-sub]");
    const firstSub = [...sub.options].find((o) => o.value !== "all");
    if (firstSub) {
      sub.value = firstSub.value;
      sub.dispatchEvent(new Event("change", { bubbles: true }));
    }

    const search = h.q<HTMLInputElement>("[data-synth-search]");
    search.value = "zzzz-no-such-thing";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    expect(h.q(".av-synth-inv-count").textContent).toContain("0 ");
    expect(h.q<HTMLInputElement>("[data-synth-search]").value).toBe("zzzz-no-such-thing");
  });

  it("zoom in/out are clamped to [65%, 125%]; reset restores 100%", () => {
    for (let i = 0; i < 10; i++) h.q('[data-synth-action="zoom-out"]').click();
    expect(h.q(".av-synth-zoom-lbl").textContent).toBe("65%");
    for (let i = 0; i < 10; i++) h.q('[data-synth-action="zoom-in"]').click();
    expect(h.q(".av-synth-zoom-lbl").textContent).toBe("125%");
    h.q('[data-synth-action="reset-view"]').click();
    expect(h.q(".av-synth-zoom-lbl").textContent).toBe("100%");
  });

  it("inventory click selects without adding; dragstart sets payload", () => {
    const card = h.q('[data-inv-tile-id="ct_05"]');
    card.click();
    expect(h.q(".av-synth-inspector").textContent).toContain("CT-EK");
    // click on the add button inside a card must not toggle selection logic
    h.q('[data-inv-tile-id="ct_06"] [data-add-tile]').click();
    const setData = vi.fn();
    const ds = new Event("dragstart", { bubbles: true });
    Object.assign(ds, { dataTransfer: { setData, effectAllowed: "" } });
    h.q('[data-inv-tile-id="ct_07"]').dispatchEvent(ds);
    expect(setData).toHaveBeenCalledWith("text/plain", "ct_07");
    // dragstart without dataTransfer is tolerated
    h.q('[data-inv-tile-id="ct_08"]').dispatchEvent(new Event("dragstart", { bubbles: true }));
  });

  it("drag-over prevents default; drop adds a block; invalid payloads are ignored", () => {
    const vp = h.q("[data-synth-viewport]");
    const over = new Event("dragover", { bubbles: true, cancelable: true });
    Object.assign(over, { dataTransfer: { dropEffect: "" } });
    vp.dispatchEvent(over);
    expect(over.defaultPrevented).toBe(true);
    vp.dispatchEvent(new Event("dragover", { bubbles: true, cancelable: true }));

    const mk = (payload: string | undefined, withDt = true): Event => {
      const e = new Event("drop", { bubbles: true, cancelable: true });
      Object.assign(e, { clientX: 300, clientY: 200 });
      if (withDt) Object.assign(e, { dataTransfer: { getData: () => payload } });
      return e;
    };
    vp.dispatchEvent(mk("not-a-tile"));
    vp.dispatchEvent(mk(undefined, false));
    expect(h.progress.placedTiles).toHaveLength(0);
    vp.dispatchEvent(mk("ct_01"));
    expect(h.progress.placedTiles).toHaveLength(1);
  });

  it("remove button deletes only that instance without starting a drag", () => {
    place(h, [
      { tileId: "ct_01", x: 20, y: 20 },
      { tileId: "ct_02", x: 500, y: 20 },
    ]);
    h.q<HTMLButtonElement>('[data-remove-instance="inst_1"]').dispatchEvent(ptr("pointerdown", 0, 0));
    h.q<HTMLButtonElement>('[data-remove-instance="inst_1"]').click();
    expect(h.progress.placedTiles.map((t) => t.instanceId)).toEqual(["inst_2"]);
  });

  it("clear board empties the canvas and resets feedback", () => {
    h.add("ct_01");
    h.q('[data-synth-action="clear-board"]').click();
    expect(h.progress.placedTiles).toHaveLength(0);
    expect(h.q(".av-synth-feedback").classList.contains("is-idle")).toBe(true);
  });

  it("tile pointer drag: click without moving only re-renders", () => {
    place(h, [{ tileId: "ct_01", x: 40, y: 40 }]);
    const n = h.updates.length;
    const t = h.q(".av-tile");
    t.dispatchEvent(ptr("pointerdown", 10, 10));
    t.dispatchEvent(ptr("pointerup", 10, 10));
    expect(h.updates.length).toBe(n);
  });

  it("tile pointer drag: free move commits position and cancels cleanly", () => {
    place(h, [{ tileId: "ct_01", x: 40, y: 40 }]);
    let t = h.q(".av-tile");
    t.dispatchEvent(ptr("pointerdown", 100, 100));
    t.dispatchEvent(ptr("pointermove", 400, 300));
    expect(t.classList.contains("is-dragging")).toBe(true);
    t.dispatchEvent(ptr("pointerup", 400, 300));
    expect(h.progress.placedTiles[0]).toMatchObject({ x: 340, y: 240 });

    t = h.q(".av-tile");
    t.dispatchEvent(ptr("pointerdown", 0, 0));
    t.dispatchEvent(ptr("pointermove", 1, 1));
    t.dispatchEvent(ptr("pointercancel", 1, 1));
    expect(h.progress.placedTiles[0]).toMatchObject({ x: 340, y: 240 });
  });

  it("pointerdown on an instance with unknown record is ignored", () => {
    place(h, [{ tileId: "ct_01", x: 40, y: 40 }]);
    const t = h.q(".av-tile");
    t.dataset.instanceId = "ghost";
    t.dispatchEvent(ptr("pointerdown", 0, 0));
    expect(h.progress.placedTiles).toHaveLength(1);
  });

  it("valid snap: Phassa onto a wholesome Mahākusala records a bond and rule", () => {
    place(h, [{ tileId: "ci_01", x: 200, y: 200 }]);
    h.add("ct_01"); // spawns elsewhere
    const moving = h.qa(".av-tile").find((e) => e.dataset.tileId === "ct_01")!;
    const id = moving.dataset.instanceId!;
    const rec = h.progress.placedTiles.find((p) => p.instanceId === id)!;
    // want moving.left against anchor.right → x = anchor.x + W
    const dx = 200 + TILE_WIDTH + 5 - rec.x;
    const dy = 205 - rec.y;
    moving.dispatchEvent(ptr("pointerdown", 0, 0));
    moving.dispatchEvent(ptr("pointermove", dx, dy));
    expect(moving.classList.contains("is-snap-preview")).toBe(true);
    moving.dispatchEvent(ptr("pointerup", dx, dy));
    expect(h.progress.validBondsFormed).toBeGreaterThanOrEqual(1);
    expect(h.q(".av-synth-feedback").classList.contains("is-valid")).toBe(true);
    expect(h.root.querySelector(".av-tile-edge.is-bonded")).not.toBeNull();
  });

  it("invalid snap: repels, flashes rejected edges and increments invalid attempts", () => {
    place(h, [{ tileId: "ci_34", x: 200, y: 200 }]);
    h.add("ct_08"); // Vitakka is not admitted by eye-consciousness
    const moving = h.qa(".av-tile").find((e) => e.dataset.tileId === "ct_08")!;
    const rec = h.progress.placedTiles.find((p) => p.tileId === "ct_08")!;
    const dx = 200 + TILE_WIDTH - rec.x;
    const dy = 200 - rec.y;
    moving.dispatchEvent(ptr("pointerdown", 0, 0));
    moving.dispatchEvent(ptr("pointermove", dx, dy));
    moving.dispatchEvent(ptr("pointerup", dx, dy));
    expect(h.progress.invalidAttempts).toBe(1);
    expect(h.root.querySelector(".av-tile-edge.is-rejected")).not.toBeNull();
    expect(h.q(".av-synth-feedback").classList.contains("is-invalid")).toBe(true);
  });

  it.each(["left", "right", "top", "bottom"] as const)("repulsion offset works for the %s side", (side) => {
    place(h, [{ tileId: "rp_01", x: 600, y: 600 }]);
    h.add("ci_01"); // nāma against rūpa → invalid_nama_rupa_mixing
    const moving = h.qa(".av-tile").find((e) => e.dataset.tileId === "ci_01")!;
    const rec = h.progress.placedTiles.find((p) => p.tileId === "ci_01")!;
    const target = {
      left: [600 + TILE_WIDTH, 600],
      right: [600 - TILE_WIDTH, 600],
      top: [600, 600 + TILE_HEIGHT],
      bottom: [600, 600 - TILE_HEIGHT],
    }[side];
    moving.dispatchEvent(ptr("pointerdown", 0, 0));
    moving.dispatchEvent(ptr("pointermove", target[0]! - rec.x, target[1]! - rec.y));
    moving.dispatchEvent(ptr("pointerup", 0, 0));
    expect(h.progress.invalidAttempts).toBe(1);
  });

  it("background pan moves the board and listeners are removed afterwards", () => {
    const vp = h.q("[data-synth-viewport]");
    vp.dispatchEvent(ptr("pointerdown", 100, 100));
    vp.dispatchEvent(ptr("pointermove", 160, 130));
    expect(h.q("[data-synth-board]").style.transform).toContain("translate(84px, 54px)");
    vp.dispatchEvent(ptr("pointerup", 160, 130));
    vp.dispatchEvent(ptr("pointermove", 500, 500));
    expect(h.q("[data-synth-board]").style.transform).toContain("translate(84px, 54px)");
    vp.dispatchEvent(ptr("pointerdown", 0, 0));
    vp.dispatchEvent(ptr("pointercancel", 0, 0));
  });

  it("pointerdown on a tile never starts a pan", () => {
    place(h, [{ tileId: "ct_01", x: 40, y: 40 }]);
    const before = h.q("[data-synth-board]").style.transform;
    h.q(".av-tile").dispatchEvent(ptr("pointerdown", 0, 0));
    h.q("[data-synth-viewport]").dispatchEvent(ptr("pointermove", 300, 300));
    expect(h.q("[data-synth-board]").style.transform).toBe(before);
  });

  it("renders milestones, unknown tile ids are skipped, and HTML is escaped", () => {
    h.progress = {
      ...createEmptySynthesisProgress(),
      discoveredMilestones: ["milestone_sabbacitta_heptad", "unknown_ms" as never],
      placedTiles: [{ instanceId: "x", tileId: "does_not_exist", x: 0, y: 0 }],
    };
    h.draw();
    expect(h.q(".av-synth-milestones").textContent).toContain("unknown_ms");
    expect(h.root.querySelectorAll(".av-tile")).toHaveLength(0);
  });

  it("commitPlacement with an unknown tile id is a no-op", () => {
    const v = h.view as unknown as {
      commitPlacement: (...a: unknown[]) => void;
      nextInstanceId: (p: AvataraSynthesisProgress) => string;
    };
    const n = h.updates.length;
    v.commitPlacement("nope", 0, 0, null, h.progress, [], h.cb);
    expect(h.updates.length).toBe(n);
    // nextInstanceId skips occupied ids
    h.progress = { ...h.progress, placedTiles: [{ instanceId: "inst_1", tileId: "ct_01", x: 0, y: 0 }] };
    expect(v.nextInstanceId(h.progress)).not.toBe("inst_1");
  });

  it("falls back to the first catalog tile when the selected id is stale", () => {
    (h.view as unknown as { selectedTileId: string }).selectedTileId = "gone";
    h.draw();
    expect(h.q(".av-synth-inspector").textContent).toContain("CK-MK1");
  });

  it("search keeps the caret when the browser reports no selectionStart", () => {
    const search = h.q<HTMLInputElement>("[data-synth-search]");
    Object.defineProperty(search, "selectionStart", { get: () => null });
    search.value = "phassa";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    expect(h.q<HTMLInputElement>("[data-synth-search]").value).toBe("phassa");
  });

  it("buttons with an emptied dataset do nothing", () => {
    place(h, [{ tileId: "ct_01", x: 20, y: 20 }]);
    const add = h.q<HTMLButtonElement>('[data-add-tile="ct_02"]');
    add.dataset.addTile = "";
    const n = h.updates.length;
    add.click();
    const rm = h.q<HTMLButtonElement>("[data-remove-instance]");
    rm.dataset.removeInstance = "";
    rm.click();
    expect(h.updates.length).toBe(n);
  });

  it("snapping next to an unknown (legacy) block does not crash", () => {
    place(h, [{ tileId: "ghost_tile", x: 300, y: 300 }]);
    h.add("ct_01");
    const moving = h.qa(".av-tile")[0]!;
    const rec = h.progress.placedTiles.find((p) => p.tileId === "ct_01")!;
    const dx = 300 + TILE_WIDTH - rec.x;
    const dy = 300 - rec.y;
    moving.dispatchEvent(ptr("pointerdown", 0, 0));
    moving.dispatchEvent(ptr("pointermove", dx, dy));
    moving.dispatchEvent(ptr("pointerup", dx, dy));
    expect(h.progress.placedTiles.some((p) => p.tileId === "ct_01")).toBe(true);
  });

  it("moving an already-bonded tile re-evaluates its previous cluster without it", () => {
    place(h, [
      { tileId: "ci_01", x: 200, y: 200 },
      { tileId: "ct_01", x: 200 + TILE_WIDTH, y: 200 },
      { tileId: "ct_02", x: 200 + TILE_WIDTH, y: 200 + TILE_HEIGHT },
    ]);
    const moving = h.qa(".av-tile").find((e) => e.dataset.tileId === "ct_01")!;
    moving.dispatchEvent(ptr("pointerdown", 0, 0));
    // drag it next to the third tile (right of ct_02)
    moving.dispatchEvent(ptr("pointermove", TILE_WIDTH, TILE_HEIGHT));
    moving.dispatchEvent(ptr("pointerup", TILE_WIDTH, TILE_HEIGHT));
    expect(h.progress.placedTiles).toHaveLength(3);
  });

  it("a rule discovered twice is stored once", () => {
    const dropNextTo = (tileId: string, anchorX: number): void => {
      h.add(tileId);
      const mv = h.qa(".av-tile").find((e) => e.dataset.tileId === tileId)!;
      const rec = h.progress.placedTiles.find((p) => p.tileId === tileId)!;
      const dx = anchorX - rec.x;
      const dy = 700 - rec.y;
      mv.dispatchEvent(ptr("pointerdown", 0, 0));
      mv.dispatchEvent(ptr("pointermove", dx, dy));
      mv.dispatchEvent(ptr("pointerup", dx, dy));
    };
    place(h, [
      { tileId: "ci_01", x: 200, y: 700 },
      { tileId: "ci_02", x: 1400, y: 700 },
    ]);
    dropNextTo("ct_01", 200 + TILE_WIDTH);
    dropNextTo("ct_02", 1400 + TILE_WIDTH);
    const codes = h.progress.discoveredRuleCodes;
    expect(new Set(codes).size).toBe(codes.length);
    expect(h.progress.validBondsFormed).toBe(2);
  });

  it("renders without throwing in all three languages for 170 inventory cards", () => {
    for (const l of ["pt", "en", "es"] as const) {
      h.lang = l;
      h.draw();
      expect(h.root.querySelectorAll("[data-inv-tile-id]")).toHaveLength(170);
    }
  });
});
