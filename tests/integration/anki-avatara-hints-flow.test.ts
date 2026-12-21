import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvataraDatasetLoader } from "../../src/abhidhammavatara/loader.js";
import { AvataraProgressStore } from "../../src/abhidhammavatara/storage.js";
import { AbhidhammavataraUI } from "../../src/abhidhammavatara/ui.js";
import type { AvataraDataset } from "../../src/abhidhammavatara/types.js";

const DATASET = JSON.parse(readFileSync("data/srs/abhidhammavatara_dataset.json", "utf-8")) as AvataraDataset;
const VERSES_JSON = readFileSync("data/srs/abhidhammavatara_verses.json", "utf-8");
const HINTS_JSON = readFileSync("data/srs/abhidhammavatara_hints.json", "utf-8");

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

type HintsBehaviour = "ok" | "http-error" | "network-error" | "wrong-shape";

describe("Anki tab key-word hints (integration with the Abhi-Avatāra UI)", () => {
  let mount: HTMLElement;
  let hintsCalls = 0;

  const stubFetch = (hints: HintsBehaviour, synonymsOk = true) => {
    hintsCalls = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (String(url).includes("abhidhammavatara_synonyms.json") && !synonymsOk) return { ok: false, json: async () => ({}) };
      if (String(url).includes("abhidhammavatara_hints.json")) {
        hintsCalls++;
        if (hints === "network-error") throw new Error("offline");
        if (hints === "http-error") return { ok: false, json: async () => ({}) };
        if (hints === "wrong-shape") return { ok: true, json: async () => ({ nope: true }) };
        return { ok: true, json: async () => JSON.parse(HINTS_JSON) };
      }
      return { ok: true, json: async () => JSON.parse(VERSES_JSON) };
    }));
  };

  const boot = async (lang: "pt" | "en" | "es" = "pt") => {
    document.body.innerHTML = "";
    mount = document.createElement("div");
    document.body.appendChild(mount);
    const ui = new AbhidhammavataraUI(mount, lang, {
      loader: new AvataraDatasetLoader(async () => ({ ok: true, dataset: DATASET })),
      store: new AvataraProgressStore(memoryStorage()),
    });
    await ui.loadAll();
    return ui;
  };
  const openAnkiCard = async () => {
    mount.querySelector<HTMLButtonElement>('[data-av-tab="anki"]')!.click();
    await settle();
    mount.querySelector<HTMLButtonElement>('[data-anki-start="0"]')!.click();
  };

  beforeEach(() => stubFetch("ok"));
  afterEach(() => vi.unstubAllGlobals());

  it("loads the hints with the Anki tab and shows them on the card front in the UI language", async () => {
    await boot("en");
    await openAnkiCard();
    const box = mount.querySelector(".av-anki-hints");
    expect(box).not.toBeNull();
    expect(box!.querySelectorAll("li").length).toBeGreaterThanOrEqual(1);
    expect(mount.querySelector("[data-anki-reveal]")).not.toBeNull();
    expect(box!.querySelector(".av-anki-hints-label")!.textContent).toBe("Key words");
  });

  it("opens the Anki cards even when the synonyms file cannot be fetched", async () => {
    stubFetch("ok", false);
    await boot("pt");
    await openAnkiCard();
    expect(mount.querySelector(".av-anki-pali")).not.toBeNull();
    expect(mount.querySelector(".pali-alts")).toBeNull();
  });

  it("labels the hint box in Portuguese and Spanish", async () => {
    await boot("pt");
    await openAnkiCard();
    expect(mount.querySelector(".av-anki-hints-label")!.textContent).toBe("Palavras-chave");
    await boot("es");
    await openAnkiCard();
    expect(mount.querySelector(".av-anki-hints-label")!.textContent).toBe("Palabras clave");
  });

  it("requests the hints file only once, however often the tab is revisited", async () => {
    await boot();
    for (let i = 0; i < 3; i++) {
      mount.querySelector<HTMLButtonElement>('[data-av-tab="anki"]')!.click();
      await settle();
      mount.querySelector<HTMLButtonElement>('[data-av-tab="study"]')!.click();
      await settle();
    }
    expect(hintsCalls).toBe(1);
  });

  it("does not fetch the hints before the Anki tab is opened", async () => {
    await boot();
    await settle();
    expect(hintsCalls).toBe(0);
  });

  for (const behaviour of ["http-error", "network-error", "wrong-shape"] as const) {
    it(`still studies normally, just without hints, when the hints file fails (${behaviour})`, async () => {
      stubFetch(behaviour);
      await boot();
      await openAnkiCard();
      await settle();
      expect(mount.querySelector(".av-anki-pali")).not.toBeNull();
      expect(mount.querySelector(".av-anki-hints")).toBeNull();
      mount.querySelector<HTMLButtonElement>("[data-anki-reveal]")!.click();
      expect(mount.querySelector(".av-anki-translation")).not.toBeNull();
    });
  }

  it("does not re-render another tab when the hints arrive late", async () => {
    await boot();
    mount.querySelector<HTMLButtonElement>('[data-av-tab="anki"]')!.click();
    mount.querySelector<HTMLButtonElement>('[data-av-tab="study"]')!.click();
    await settle();
    expect(mount.querySelector('[data-av-tab="study"]')!.getAttribute("aria-selected")).toBe("true");
    expect(mount.querySelector(".av-anki")).toBeNull();
  });
});
