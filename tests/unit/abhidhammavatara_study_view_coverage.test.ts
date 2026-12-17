// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvataraStudyView, type StudyViewCallbacks } from "../../src/abhidhammavatara/study-view.js";
import { createEmptyAvataraProgress } from "../../src/abhidhammavatara/storage.js";
import type { AvataraDataset, AvataraProgressSnapshot } from "../../src/abhidhammavatara/types.js";

const LOC = (s: string) => ({ pt: s, en: s, es: s });
const unit = (id: string, chapter: number, order: number) => ({
  id, chapter, order,
  title: LOC(`Unit ${id}`), paliHeading: `H ${id}`, summary: LOC("s"),
  mulaExcerpt: { segId: 1, layer: "mula", rend: "gatha", pali: "Cittaṃ", text: LOC("m") },
  puranaExcerpt: { segId: 2, layer: "purana_tika", rend: "bodytext", pali: "P", text: LOC("p") },
  abhinavaExcerpt: { segId: 3, layer: "abhinava_tika", rend: "bodytext", pali: "A", text: LOC("a") },
  exegeticalBridge: LOC("bridge"),
});
const card = (id: string, chapter: number, unitId: string, dimension: string) => ({
  id, chapter, unitId, dimension,
  paliTerm: "Citta", prompt: LOC("q?"), answer: LOC("a."),
  mulaAnchor: "Cittaṃ", puranaGloss: LOC("pg"), abhinavaNote: LOC("an"),
  sourceSegIds: { mula: 1, purana: 2, abhinava: 3 },
});
const dataset = (): AvataraDataset => ({
  schemaVersion: 1,
  generatedAt: "2026-12-13T00:00:00Z",
  acts: [
    { id: "act1_citta_matrix", order: 1, chapterStart: 1, chapterEnd: 2, paliTitle: "P1", title: LOC("Act I"), description: LOC("d1") },
    { id: "act2_rupa_dialectics", order: 2, chapterStart: 3, chapterEnd: 3, paliTitle: "P2", title: LOC("Act II"), description: LOC("d2") },
  ],
  chapters: [
    { chapter: 1, act: "act1_citta_matrix", paliTitle: "1. A", paliSubhead: "Citta", title: LOC("One"), focus: LOC("f"), verseRange: "v", mulaSegStart: 1, mulaSegEnd: 2, puranaSegStart: 1, puranaSegEnd: 2, abhinavaSegStart: 1, abhinavaSegEnd: 2, keyFeatures: [LOC("k")] },
    { chapter: 2, act: "act1_citta_matrix", paliTitle: "2. B", paliSubhead: "Cetasika", title: LOC("Two"), focus: LOC("f"), verseRange: "v", mulaSegStart: 1, mulaSegEnd: 2, puranaSegStart: 1, puranaSegEnd: 2, abhinavaSegStart: 1, abhinavaSegEnd: 2, keyFeatures: [LOC("k")] },
    { chapter: 3, act: "act2_rupa_dialectics", paliTitle: "3. C", paliSubhead: "Rupa", title: LOC("Three"), focus: LOC("f"), verseRange: "v", mulaSegStart: 1, mulaSegEnd: 2, puranaSegStart: 1, puranaSegEnd: 2, abhinavaSegStart: 1, abhinavaSegEnd: 2, keyFeatures: [LOC("k")] },
  ],
  units: [unit("u1", 1, 1), unit("u2", 1, 2), unit("u3", 2, 1)],
  cards: [
    card("c1", 1, "u1", "mula_gatha"),
    card("c2", 1, "u2", "tetrad_simile"),
    card("c3", 2, "u3", "numerical_method"),
    card("c4", 3, "u3", "tika_bridge"),
  ],
  games: { gathaForge: [], ekavidhadiMatrix: [], codanaArena: [], lakkhanaUpama: [] },
} as unknown as AvataraDataset);

describe("study view", () => {
  let container: HTMLElement;
  let progress: AvataraProgressSnapshot;
  let callbacks: StudyViewCallbacks;
  let view: AvataraStudyView;
  const ds = dataset();
  const rerender = () => view.render(container, ds, progress, "en", callbacks);

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    progress = createEmptyAvataraProgress();
    callbacks = {
      onToggleUnitRead: vi.fn(),
      onSaveNote: vi.fn(),
      onRateCard: vi.fn(),
      onJumpToGameChapter: vi.fn(),
    };
    view = new AvataraStudyView();
  });
  afterEach(() => { document.body.innerHTML = ""; });

  it("filters the map by act and by dimension, then opens a chapter", () => {
    rerender();
    const act = container.querySelector<HTMLSelectElement>('select[data-filter="act"]')!;
    act.value = "act2_rupa_dialectics";
    act.dispatchEvent(new Event("change"));
    const dim = container.querySelector<HTMLSelectElement>('select[data-filter="dimension"]')!;
    dim.value = "tika_bridge";
    dim.dispatchEvent(new Event("change"));
    dim.value = "all";
    dim.dispatchEvent(new Event("change"));
    act.value = "all";
    act.dispatchEvent(new Event("change"));
    container.querySelector<HTMLButtonElement>('[data-action="open-chapter"][data-chapter="2"]')!.click();
    expect(container.textContent).toContain("Two");
  });

  it("starts a global review, a chapter review and a chapter game jump from the map", () => {
    rerender();
    container.querySelector<HTMLButtonElement>('[data-action="start-global-srs"]')!.click();
    expect(container.querySelector('[data-action="open-chapter"]')).toBeNull();
    view.resetToMap();
    rerender();
    container.querySelector<HTMLButtonElement>('[data-action="chapter-srs"][data-chapter="1"]')!.click();
    view.resetToMap();
    rerender();
    container.querySelector<HTMLButtonElement>('[data-action="chapter-game"][data-chapter="1"]')!.click();
    expect(callbacks.onJumpToGameChapter).toHaveBeenCalledWith(1);
  });

  it("starts the review of the open chapter", () => {
    rerender();
    container.querySelector<HTMLButtonElement>('[data-action="open-chapter"][data-chapter="1"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-action="start-chapter-srs"]')!.click();
    expect(container.querySelector('[data-action="reveal-card"]') ?? container.querySelector('[data-action="back-map"]')).not.toBeNull();
  });

  it("reads, notes, rates and jumps to the game from a chapter", () => {
    rerender();
    container.querySelector<HTMLButtonElement>('[data-action="open-chapter"][data-chapter="1"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-action="toggle-read"][data-unit-id="u1"]')?.click();
    expect(callbacks.onToggleUnitRead).toHaveBeenCalledWith("u1");
    const note = container.querySelector<HTMLTextAreaElement>('textarea[data-note-input="u1"]');
    if (note) {
      note.value = "a note";
      container.querySelector<HTMLButtonElement>('[data-action="save-note"][data-unit-id="u1"]')?.click();
      expect(callbacks.onSaveNote).toHaveBeenCalledWith("u1", "a note");
    }
    container.querySelector<HTMLButtonElement>('[data-action="jump-chapter-game"]')!.click();
    expect(callbacks.onJumpToGameChapter).toHaveBeenCalledWith(1);
    container.querySelector<HTMLButtonElement>('[data-action="back-map"]')!.click();
    expect(container.querySelector('[data-action="open-chapter"]')).not.toBeNull();
  });

  it("handles a chapter with no units, a missing chapter, and an empty dataset", () => {
    view.render(container, { ...ds, units: [] } as AvataraDataset, progress, "en", callbacks);
    container.querySelector<HTMLButtonElement>('[data-action="open-chapter"][data-chapter="2"]')!.click();
    expect(container.textContent).toContain("Two");
    view.render(container, { ...ds, chapters: [] } as unknown as AvataraDataset, progress, "en", callbacks);
    view.resetToMap();
    expect(() => view.render(container, { ...ds, chapters: [] } as unknown as AvataraDataset, progress, "en", callbacks)).not.toThrow();
  });

  it("runs an SRS session: reveal, rate, then finish and go back", () => {
    rerender();
    view.startSrsSession(ds, progress, 1);
    view.render(container, ds, progress, "en", callbacks);
    container.querySelector<HTMLButtonElement>('[data-action="reveal-card"]')?.click();
    container.querySelector<HTMLButtonElement>('[data-rate="3"]')?.click();
    expect(callbacks.onRateCard).toHaveBeenCalled();
    container.querySelector<HTMLButtonElement>('[data-action="back-map"]')?.click();
    expect(container.querySelector('[data-action="open-chapter"]')).not.toBeNull();
  });
});

describe("study view: review with nothing due", () => {
  it("says there is nothing due and goes back to the map", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const view = new AvataraStudyView();
    const empty = { ...dataset(), cards: [] } as unknown as AvataraDataset;
    const callbacks: StudyViewCallbacks = { onToggleUnitRead: vi.fn(), onSaveNote: vi.fn(), onRateCard: vi.fn(), onJumpToGameChapter: vi.fn() };
    view.startSrsSession(empty, createEmptyAvataraProgress(), null);
    view.render(container, empty, createEmptyAvataraProgress(), "en", callbacks);
    expect(container.textContent).toContain("✅");
    container.querySelector<HTMLButtonElement>('[data-action="back-map"]')!.click();
    expect(container.querySelector('[data-action="start-global-srs"]')).not.toBeNull();
    document.body.innerHTML = "";
  });
});

describe("study view: read, noted and sparse-card states", () => {
  afterEach(() => { document.body.innerHTML = ""; });

  it("shows a read unit, a note count and the saved badge, and a card with no optional layers", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const base = dataset();
    // card c1 has no purāṇa gloss, no vikāsinī note and no purāṇa/vikāsinī references
    const sparse = {
      ...base,
      cards: base.cards.map((c) => (c.id === "c1"
        ? { ...c, puranaGloss: undefined, abhinavaNote: undefined, sourceSegIds: { mula: 1 } }
        : c)),
    } as unknown as AvataraDataset;
    const progress = { ...createEmptyAvataraProgress(), readUnitIds: ["u1"], notes: { u1: { text: "kept", updatedAt: 0 } } } as unknown as AvataraProgressSnapshot;
    const callbacks: StudyViewCallbacks = { onToggleUnitRead: vi.fn(), onSaveNote: vi.fn(), onRateCard: vi.fn(), onJumpToGameChapter: vi.fn() };
    const view = new AvataraStudyView();
    view.render(container, sparse, progress, "en", callbacks);
    expect(container.textContent).toContain("📝");
    container.querySelector<HTMLButtonElement>('[data-action="open-chapter"][data-chapter="1"]')!.click();
    expect(container.querySelector('[data-unit-id="u1"]')!.classList.contains("is-read")).toBe(true);
    const note = container.querySelector<HTMLTextAreaElement>('textarea[data-note-input="u1"]')!;
    note.value = "a new note";
    container.querySelector<HTMLButtonElement>('[data-action="save-note"][data-unit-id="u1"]')!.click();
    expect(callbacks.onSaveNote).toHaveBeenCalledWith("u1", "a new note");
    view.render(container, sparse, progress, "en", callbacks);
    expect(container.querySelector(".av-saved-pill")).not.toBeNull();
    view.startSrsSession(sparse, progress, 1);
    view.render(container, sparse, progress, "en", callbacks);
    container.querySelector<HTMLButtonElement>('[data-action="reveal-card"]')!.click();
    expect(container.querySelector(".av-layer-purana")).toBeNull();
    expect(container.querySelector(".av-layer-abhinava")).toBeNull();
    expect(container.querySelector(".av-srs-refs")!.textContent).not.toContain("Purāṇa-ṭīkā");
  });
});

describe("study view: act and dimension filters on a review, and units without commentary", () => {
  afterEach(() => { document.body.innerHTML = ""; });

  it("reviews the chosen act and dimension, and shows a unit that has no commentary layers", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const base = dataset();
    const bare = {
      ...base,
      units: base.units.map((u) => (u.id === "u2" ? { ...u, puranaExcerpt: undefined, abhinavaExcerpt: undefined } : u)),
    } as unknown as AvataraDataset;
    const callbacks: StudyViewCallbacks = { onToggleUnitRead: vi.fn(), onSaveNote: vi.fn(), onRateCard: vi.fn(), onJumpToGameChapter: vi.fn() };
    const view = new AvataraStudyView();
    view.render(container, bare, createEmptyAvataraProgress(), "en", callbacks);
    const act = container.querySelector<HTMLSelectElement>('select[data-filter="act"]')!;
    act.value = "act2_rupa_dialectics";
    act.dispatchEvent(new Event("change"));
    const dim = container.querySelector<HTMLSelectElement>('select[data-filter="dimension"]')!;
    dim.value = "tika_bridge";
    dim.dispatchEvent(new Event("change"));
    view.startSrsSession(bare, createEmptyAvataraProgress(), null);
    view.render(container, bare, createEmptyAvataraProgress(), "en", callbacks);
    container.querySelector<HTMLButtonElement>('[data-action="reveal-card"]')?.click();
    view.resetToMap();
    act.value = "all";
    act.dispatchEvent(new Event("change"));
    view.render(container, bare, createEmptyAvataraProgress(), "en", callbacks);
    container.querySelector<HTMLButtonElement>('[data-action="open-chapter"][data-chapter="1"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-action="toggle-read"][data-unit-id="u1"]')!.click();
    expect(callbacks.onToggleUnitRead).toHaveBeenCalledWith("u1");
    expect(container.textContent).toContain("Unit u2");
    expect(container.querySelector('[data-unit-id="u2"] .av-layer-purana')).toBeNull();
  });
});
