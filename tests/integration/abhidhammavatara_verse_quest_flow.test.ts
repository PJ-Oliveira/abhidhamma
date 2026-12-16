import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvataraDatasetLoader } from "../../src/abhidhammavatara/loader.js";
import { AvataraProgressStore, normalizeAvataraProgress, parseAvataraBackupJson, serializeAvataraBackupJson } from "../../src/abhidhammavatara/storage.js";
import { AbhidhammavataraUI } from "../../src/abhidhammavatara/ui.js";
import type { AvataraDataset } from "../../src/abhidhammavatara/types.js";

const DATASET = JSON.parse(readFileSync("data/srs/abhidhammavatara_dataset.json", "utf-8")) as AvataraDataset;
const VERSES_JSON = readFileSync("data/srs/abhidhammavatara_verses.json", "utf-8");

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear() { data.clear(); },
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, String(v)),
  };
}

const settle = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); };

describe("Verse Quest inside the Abhi-Avatāra module", () => {
  let mount: HTMLElement;
  let store: AvataraProgressStore;

  const boot = async (lang: "pt" | "en" | "es" = "en") => {
    document.body.innerHTML = "";
    mount = document.createElement("div");
    document.body.appendChild(mount);
    store = new AvataraProgressStore(memoryStorage());
    const ui = new AbhidhammavataraUI(mount, lang, { loader: new AvataraDatasetLoader(async () => ({ ok: true, dataset: DATASET })), store });
    await ui.loadAll();
    return ui;
  };
  const openQuest = async (ui: AbhidhammavataraUI) => {
    mount.querySelector<HTMLButtonElement>('[data-av-tab="quest"]')!.click();
    await settle();
    return ui;
  };

  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => JSON.parse(VERSES_JSON) })));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("has a Verse Quest tab; opening it loads the verse bank lazily and shows the chapter map", async () => {
    const ui = await boot();
    expect(mount.querySelector('[data-av-tab="quest"]')!.textContent).toContain("Verse Quest");
    expect(fetch).not.toHaveBeenCalled();
    await openQuest(ui);
    // the verse bank, plus the reading aids (word meanings and verse skeleton) fetched alongside it
    const urls = () => vi.mocked(fetch).mock.calls.map((c) => String(c[0]));
    expect(urls().filter((u) => u.endsWith("abhidhammavatara_verses.json"))).toHaveLength(1);
    expect(urls().filter((u) => /abhidhammavatara_(words|skeleton)\.json$/.test(u))).toHaveLength(2);
    expect(mount.querySelectorAll("[data-vq-chapter-card]")).toHaveLength(25);
    expect(mount.querySelector("[data-vq-chapter-card='1'] .av-vq-chname")!.textContent).toBe("1. Cittaniddeso");
    expect(mount.querySelector('[data-av-tab="quest"]')!.getAttribute("aria-selected")).toBe("true");
    // switching tabs back and forth does not refetch
    mount.querySelector<HTMLButtonElement>('[data-av-tab="study"]')!.click();
    await openQuest(ui);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("answering saves the progress (survives a reload) without wiping the other tabs' data", async () => {
    const ui = await boot();
    await openQuest(ui);
    mount.querySelector<HTMLButtonElement>("[data-vq-start]")!.click();
    mount.querySelector<HTMLButtonElement>("[data-vq-giveup]")!.click();
    await settle();
    const saved = await store.load();
    expect(saved.verseQuest!.totalAnswers).toBe(1);
    expect(saved.verseQuest!.verses["1"]).toBeDefined();
    expect(saved.synthesis).toBeDefined();
    // a second UI over the same store sees the XP/answers
    const ui2 = new AbhidhammavataraUI(mount, "pt", { loader: new AvataraDatasetLoader(async () => ({ ok: true, dataset: DATASET })), store });
    await ui2.loadAll();
    await openQuest(ui2);
    expect(mount.textContent).toContain("Missão dos Versos");
  });

  it("a failed or malformed verse bank shows an error, and a later tab visit retries", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    const ui = await boot("es");
    await openQuest(ui);
    expect(mount.querySelector(".av-vq-msg")!.textContent).toContain("No se pudieron cargar");
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ schemaVersion: 9 }) })));
    const ui2 = await boot("en");
    await openQuest(ui2);
    expect(mount.querySelector(".av-vq-msg")!.textContent).toContain("could not be loaded");
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => ({}) })));
    const ui3 = await boot("pt");
    await openQuest(ui3);
    expect(mount.querySelector(".av-vq-msg")!.textContent).toContain("Não foi possível");
  });

  it("the JSON backup carries the quest progress and normalisation tolerates damage", async () => {
    const ui = await boot();
    await openQuest(ui);
    mount.querySelector<HTMLButtonElement>("[data-vq-start]")!.click();
    mount.querySelector<HTMLButtonElement>("[data-vq-giveup]")!.click();
    await settle();
    const json = ui.exportBackupString();
    const parsed = parseAvataraBackupJson(json);
    expect(parsed.verseQuest!.totalAnswers).toBe(1);
    const raw = JSON.parse(serializeAvataraBackupJson(parsed));
    raw.verseQuest = { xp: "lots", verses: { "1": { level: 99 } } };
    const back = normalizeAvataraProgress(raw);
    expect(back.verseQuest!.xp).toBe(0);
    expect(back.verseQuest!.verses["1"]!.level).toBe(5);
    // importing it merges (never loses what we already had)
    expect(await ui.handleImportJsonText(JSON.stringify(raw))).toBe(true);
    expect((await store.load()).verseQuest!.totalAnswers).toBe(1);
  });
});
