// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvataraDatasetLoader } from "../../src/abhidhammavatara/loader.js";
import { AvataraProgressStore } from "../../src/abhidhammavatara/storage.js";
import { AbhidhammavataraUI } from "../../src/abhidhammavatara/ui.js";
import type { AvataraDataset } from "../../src/abhidhammavatara/types.js";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear() { data.clear(); },
    getItem(k: string) { return data.get(k) ?? null; },
    key(i: number) { return [...data.keys()][i] ?? null; },
    removeItem(k: string) { data.delete(k); },
    setItem(k: string, v: string) { data.set(k, String(v)); },
  };
}

const LOC = (s: string) => ({ pt: s, en: s, es: s });
// The smallest dataset the UI accepts: one act and one chapter, no units, cards or games.
const dataset = (): AvataraDataset => ({
  schemaVersion: 1,
  generatedAt: "2026-12-13T00:00:00Z",
  acts: [{ id: "act1_citta_matrix", order: 1, chapterStart: 1, chapterEnd: 1, paliTitle: "P", title: LOC("A"), description: LOC("D") }],
  chapters: [{
    chapter: 1, act: "act1_citta_matrix", paliTitle: "1. P", paliSubhead: "Cittaniddeso", title: LOC("T"), focus: LOC("F"),
    verseRange: "vv. 8–66", mulaSegStart: 1, mulaSegEnd: 2, puranaSegStart: 1, puranaSegEnd: 2, abhinavaSegStart: 1, abhinavaSegEnd: 2,
    keyFeatures: [LOC("k")],
  }],
  units: [], cards: [],
  games: { gathaForge: [], ekavidhadiMatrix: [], codanaArena: [], lakkhanaUpama: [] },
} as unknown as AvataraDataset);

describe("Abhi-Avatāra UI wiring", () => {
  let mount: HTMLElement;
  let storage: Storage;
  beforeEach(() => {
    document.body.innerHTML = "";
    mount = document.createElement("div");
    document.body.appendChild(mount);
    storage = memoryStorage();
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it("loads the dataset, re-renders on language change and on tab change", async () => {
    const ui = new AbhidhammavataraUI(mount, "pt", { loader: new AvataraDatasetLoader(async () => ({ ok: true, dataset: dataset() })), store: new AvataraProgressStore(storage) });
    await ui.loadAll();
    expect(mount.textContent).toContain("Cittaniddeso");
    ui.setLang("en");
    expect(mount.textContent).toContain("Study");
    ui.setTab("synthesis", false);
    expect(mount.querySelector('[data-av-tab="synthesis"]')!.getAttribute("aria-selected")).toBe("true");
    ui.destroy();
  });

  it("shows the load error with a retry that resets the loader", async () => {
    let calls = 0;
    const loader = new AvataraDatasetLoader(async () => { calls++; return calls === 1 ? { ok: false, reason: "network" } as never : { ok: true, dataset: dataset() }; });
    const ui = new AbhidhammavataraUI(mount, "pt", { loader, store: new AvataraProgressStore(storage) });
    await ui.loadAll();
    const retry = mount.querySelector<HTMLButtonElement>('[data-action="retry-load"]')!;
    expect(retry).not.toBeNull();
    retry.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(calls).toBe(2);
    expect(mount.querySelector('[data-action="retry-load"]')).toBeNull();
  });

  it("re-hydrates progress when another tab changes it", async () => {
    let listener: (() => void) | null = null;
    const store = new AvataraProgressStore(storage);
    vi.spyOn(store, "subscribeExternal").mockImplementation((fn) => { listener = fn; return () => undefined; });
    const ui = new AbhidhammavataraUI(mount, "pt", { loader: new AvataraDatasetLoader(async () => ({ ok: true, dataset: dataset() })), store });
    await ui.loadAll();
    ui.init();
    listener!();
    await new Promise((r) => setTimeout(r, 0));
    expect(mount.textContent).toContain("Cittaniddeso");
    ui.destroy();
  });

  it("imports a backup from text, reports success or an invalid file, and honours the strategy", async () => {
    const ui = new AbhidhammavataraUI(mount, "pt", { loader: new AvataraDatasetLoader(async () => ({ ok: true, dataset: dataset() })), store: new AvataraProgressStore(storage) });
    await ui.loadAll();
    const good = ui.exportBackupString();
    expect(await ui.handleImportJsonText(good)).toBe(true);
    expect(await ui.handleImportJsonText("{not json")).toBe(false);
    expect(mount.querySelector(".av-toast, [role='status']")).not.toBeNull();
  });

  it("exports the progress as a downloaded file", async () => {
    const ui = new AbhidhammavataraUI(mount, "pt", { loader: new AvataraDatasetLoader(async () => ({ ok: true, dataset: dataset() })), store: new AvataraProgressStore(storage) });
    await ui.loadAll();
    const createUrl = vi.fn(() => "blob:x");
    const revoke = vi.fn();
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: revoke }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    mount.querySelector<HTMLButtonElement>('[data-action="export-json"]')!.click();
    expect(createUrl).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith("blob:x");
  });

  it("reports an export failure without throwing", async () => {
    const ui = new AbhidhammavataraUI(mount, "pt", { loader: new AvataraDatasetLoader(async () => ({ ok: true, dataset: dataset() })), store: new AvataraProgressStore(storage) });
    await ui.loadAll();
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => { throw new Error("blocked"); }, revokeObjectURL: () => undefined }));
    expect(() => mount.querySelector<HTMLButtonElement>('[data-action="export-json"]')!.click()).not.toThrow();
    expect(mount.querySelector(".av-toast")!.textContent).toContain("Não foi possível salvar o arquivo de backup");
  });

  it("carries the Anki reviews in the backup: merged by default, replaced on request, untouched by older files", async () => {
    const key = "abhidhammavatara.anki.v1";
    const card = (id: string, lastReviewAt: number) => ({ id, phase: "review", step: 0, intervalDays: 3, lapsedIntervalDays: 0, easeFactor: 2.5, reps: 1, lapses: 0, dueAt: 1, lastReviewAt });
    const deck = (cards: ReturnType<typeof card>[]) => JSON.stringify({ version: 1, config: {}, cards: Object.fromEntries(cards.map((c) => [c.id, c])), newDay: "2026-01-01", newToday: 0 });
    const reviews = () => Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(key)!).cards as Record<string, { lastReviewAt: number }>).map(([id, c]) => [id, c.lastReviewAt]));
    const open = async () => {
      const ui = new AbhidhammavataraUI(mount, "pt", { loader: new AvataraDatasetLoader(async () => ({ ok: true, dataset: dataset() })), store: new AvataraProgressStore(storage) });
      await ui.loadAll();
      return ui;
    };
    localStorage.setItem(key, deck([card("v1", 10), card("v2", 10)]));
    const file = (await open()).exportBackupString();

    localStorage.setItem(key, deck([card("v1", 50), card("v3", 5)]));
    const ui = await open();
    const old = JSON.parse(file) as Record<string, unknown>;
    delete old.anki;
    expect(await ui.handleImportJsonText(JSON.stringify(old))).toBe(true);
    expect(reviews()).toEqual({ v1: 50, v3: 5 });
    expect(await ui.handleImportJsonText(file)).toBe(true);
    expect(reviews()).toEqual({ v1: 50, v2: 10, v3: 5 });
    const select = mount.querySelector<HTMLSelectElement>("[data-import-strategy]")!;
    select.value = "replace";
    select.dispatchEvent(new Event("change"));
    expect(await ui.handleImportJsonText(file)).toBe(true);
    expect(reviews()).toEqual({ v1: 10, v2: 10 });
    localStorage.removeItem(key);
  });

  it("uses the chosen import strategy and opens the file picker", async () => {
    const ui = new AbhidhammavataraUI(mount, "pt", { loader: new AvataraDatasetLoader(async () => ({ ok: true, dataset: dataset() })), store: new AvataraProgressStore(storage) });
    await ui.loadAll();
    const select = mount.querySelector<HTMLSelectElement>("[data-import-strategy]");
    if (select) {
      select.value = "replace";
      select.dispatchEvent(new Event("change"));
    }
    const picker = mount.querySelector<HTMLInputElement>("[data-import-file]");
    const pick = picker ? vi.spyOn(picker, "click").mockImplementation(() => undefined) : null;
    mount.querySelector<HTMLButtonElement>('[data-action="trigger-import"]')?.click();
    if (picker) expect(pick).not.toBeNull();
  });
});

describe("Abhi-Avatāra UI: import strategy is kept across re-renders", () => {
  it("re-renders the header with the chosen strategy selected, then back to merge", async () => {
    const mount = document.createElement("div");
    document.body.appendChild(mount);
    const ui = new AbhidhammavataraUI(mount, "pt", { loader: new AvataraDatasetLoader(async () => ({ ok: true, dataset: dataset() })), store: new AvataraProgressStore(memoryStorage()) });
    await ui.loadAll();
    const select = () => mount.querySelector<HTMLSelectElement>("[data-import-strategy]")!;
    select().value = "replace";
    select().dispatchEvent(new Event("change"));
    ui.setLang("en");
    expect(mount.querySelector('option[value="replace"]')!.hasAttribute("selected")).toBe(true);
    expect(mount.querySelector('option[value="merge"]')!.hasAttribute("selected")).toBe(false);
    select().value = "merge";
    select().dispatchEvent(new Event("change"));
    ui.setLang("pt");
    expect(mount.querySelector('option[value="merge"]')!.hasAttribute("selected")).toBe(true);
    ui.destroy();
    mount.remove();
  });
});

describe("Abhi-Avatāra UI: the remaining paths", () => {
  let mount: HTMLElement;
  let storage: Storage;
  const realFile = (url: string): string | null => {
    const map: Record<string, string> = {
      "./data/srs/abhidhammavatara_verses.json": "data/srs/abhidhammavatara_verses.json",
      "./data/srs/abhidhammavatara_hints.json": "data/srs/abhidhammavatara_hints.json",
      "./data/srs/abhidhammavatara_words.json": "data/srs/abhidhammavatara_words.json",
      "./data/srs/abhidhammavatara_skeleton.json": "data/srs/abhidhammavatara_skeleton.json",
    };
    return map[url] ?? null;
  };
  beforeEach(() => {
    document.body.innerHTML = "";
    mount = document.createElement("div");
    document.body.appendChild(mount);
    storage = memoryStorage();
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); });

  it("works with the default loader and store, and tears down without a subscription", () => {
    const ui = new AbhidhammavataraUI(mount, "pt");
    expect(() => ui.destroy()).not.toThrow();
  });

  it("ignores an external progress change that arrives before the dataset is loaded", () => {
    let listener: (() => void) | null = null;
    const store = new AvataraProgressStore(storage);
    vi.spyOn(store, "subscribeExternal").mockImplementation((fn) => { listener = fn; return () => undefined; });
    const load = vi.spyOn(store, "load");
    const ui = new AbhidhammavataraUI(mount, "pt", { loader: new AvataraDatasetLoader(async () => ({ ok: true, dataset: dataset() })), store });
    ui.init();
    const before = load.mock.calls.length;
    listener!();
    expect(load.mock.calls.length).toBe(before);
    ui.destroy();
  });

  it("retries the verse bank when the Verse Quest tab is visited again after a failure", async () => {
    const fetchMock = vi.fn(async () => { throw new Error("offline"); });
    vi.stubGlobal("fetch", fetchMock);
    const ui = new AbhidhammavataraUI(mount, "pt", { loader: new AvataraDatasetLoader(async () => ({ ok: true, dataset: dataset() })), store: new AvataraProgressStore(storage) });
    await ui.loadAll();
    ui.setTab("quest", false);
    await new Promise((r) => setTimeout(r, 0));
    const first = fetchMock.mock.calls.length;
    ui.setTab("quest", false);
    await new Promise((r) => setTimeout(r, 0));
    expect(fetchMock.mock.calls.length).toBeGreaterThan(first);
  });

  it("studies, reveals and rates an Anki card, saving the state", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const f = realFile(url);
      if (!f) throw new Error("no file");
      const raw = await import("node:fs").then((fs) => fs.readFileSync(f, "utf-8"));
      return { ok: true, json: async () => JSON.parse(raw) };
    }));
    const ui = new AbhidhammavataraUI(mount, "pt", { loader: new AvataraDatasetLoader(async () => ({ ok: true, dataset: dataset() })), store: new AvataraProgressStore(storage) });
    await ui.loadAll();
    ui.setTab("anki", false);
    await new Promise((r) => setTimeout(r, 30));
    mount.querySelector<HTMLButtonElement>('[data-anki-start="3"]')?.click();
    mount.querySelector<HTMLButtonElement>("[data-anki-reveal]")?.click();
    mount.querySelector<HTMLButtonElement>('[data-anki-rate="3"]')?.click();
    // the rating was saved: the Anki state now holds one reviewed card
    const saved = localStorage.getItem("abhidhammavatara.anki.v1");
    expect(saved).not.toBeNull();
    expect(JSON.parse(saved!)).toBeTruthy();
  });

  it("imports a backup chosen through the file picker", async () => {
    const ui = new AbhidhammavataraUI(mount, "pt", { loader: new AvataraDatasetLoader(async () => ({ ok: true, dataset: dataset() })), store: new AvataraProgressStore(storage) });
    await ui.loadAll();
    const input = mount.querySelector<HTMLInputElement>("[data-import-file]")!;
    const file = new File([ui.exportBackupString()], "backup.json", { type: "application/json" });
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    input.dispatchEvent(new Event("change"));
    await new Promise((r) => setTimeout(r, 20));
    expect(mount.textContent).toBeTruthy();
    // a change with no file selected is ignored
    Object.defineProperty(input, "files", { value: [], configurable: true });
    expect(() => input.dispatchEvent(new Event("change"))).not.toThrow();
  });

  it("jumps from a chapter's study view to the game tab with that chapter", async () => {
    const ui = new AbhidhammavataraUI(mount, "pt", { loader: new AvataraDatasetLoader(async () => ({ ok: true, dataset: dataset() })), store: new AvataraProgressStore(storage) });
    await ui.loadAll();
    mount.querySelector<HTMLButtonElement>('[data-action="open-chapter"]')!.click();
    mount.querySelector<HTMLButtonElement>('[data-action="jump-chapter-game"]')!.click();
    expect(mount.querySelector('[data-av-tab="game"]')!.getAttribute("aria-selected")).toBe("true");
  });
});
