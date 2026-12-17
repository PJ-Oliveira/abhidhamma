import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

const indexHtml = readFileSync(resolve(process.cwd(), "index.html"), "utf-8");
const LOC = (s: string) => ({ pt: s, en: s, es: s });
const miniDataset = {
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
};
const origFetch = globalThis.fetch;
const origSw = (navigator as any).serviceWorker;
const wait = (ms = 60) => new Promise((r) => setTimeout(r, ms));

describe("app shell: Abhi-Avatāra panel, companion dictionary and sub-tab routes", () => {
  beforeEach(() => {
    vi.resetModules();
    document.documentElement.innerHTML = indexHtml;
    localStorage.clear();
    localStorage.setItem("panelW", "260");
    Element.prototype.scrollIntoView = vi.fn();
    Object.defineProperty(navigator, "serviceWorker", {
      value: { register: vi.fn(async () => ({ update: vi.fn(async () => {}) })) },
      configurable: true,
      writable: true,
    });
    globalThis.fetch = vi.fn(async (url: RequestInfo | URL) => {
      const u = String(url);
      if (u.endsWith("data/manifest.json")) return new Response(JSON.stringify({ groups: {} }), { status: 200 });
      if (u.includes("abhidhammavatara_dataset.json")) return new Response(JSON.stringify(miniDataset), { status: 200 });
      return new Response("not json", { status: 200 });
    }) as any;
  });

  afterEach(() => {
    globalThis.fetch = origFetch;
    if (origSw === undefined) delete (navigator as any).serviceWorker;
    else Object.defineProperty(navigator, "serviceWorker", { value: origSw, configurable: true, writable: true });
    window.location.hash = "";
  });

  it("opens the study from the rail, keeps it under the dictionary, and leaves it again", async () => {
    await import("../../src/app.js");
    await wait();

    document.querySelector<HTMLElement>('.rail-btn[data-panel="study-abhidhammavatara"]')!.click();
    await wait();
    const overlay = document.getElementById("reader-avatara")!;
    expect(overlay.style.display).toBe("flex");
    expect(overlay.innerHTML.length).toBeGreaterThan(0);

    document.querySelector<HTMLElement>('.rail-btn[data-panel="dictionary"]')!.click();
    await wait();
    expect(overlay.style.display).toBe("flex");
    expect(document.querySelector('.rail-btn[data-panel="study-abhidhammavatara"]')!.classList.contains("companion-of")).toBe(true);

    document.querySelector<HTMLElement>('.rail-btn[data-panel="study-abhidhammavatara"]')!.click();
    await wait();
    document.querySelector<HTMLElement>('.rail-btn[data-panel="srs"]')?.click();
    await wait();
    expect(document.querySelectorAll(".rail-btn.companion-of").length).toBe(0);
    expect(overlay.style.display).toBe("none");
  });

  it("follows a language change while the study is open", async () => {
    await import("../../src/app.js");
    await wait();
    document.querySelector<HTMLElement>('.rail-btn[data-panel="study-abhidhammavatara"]')!.click();
    await wait();
    window.dispatchEvent(new Event("languageChanged"));
    await wait();
    expect(document.getElementById("reader-avatara")!.style.display).toBe("flex");
  });

  it("opens the study on a sub-tab when the page loads on that address", async () => {
    window.location.hash = "#/study-abhidhammavatara/quest";
    await import("../../src/app.js");
    await wait();
    expect(document.getElementById("reader-avatara")!.style.display).toBe("flex");
  });

  it("copes with a language change and a work link before the manifest has loaded", async () => {
    globalThis.fetch = vi.fn(async (url: RequestInfo | URL) => {
      if (String(url).endsWith("data/manifest.json")) return new Promise<Response>(() => {});
      return new Response("not json", { status: 200 });
    }) as any;
    window.location.hash = "#/tipitaka/dhammasangani/mula/0";
    await import("../../src/app.js");
    await wait();
    const select = document.getElementById("setting-lang") as HTMLSelectElement;
    select.value = select.value === "es" ? "pt" : "es";
    select.dispatchEvent(new Event("change"));
    await wait();
    expect(document.getElementById("reader-avatara")!.style.display).toBe("none");
  });

  it("re-translates the study when the interface language changes", async () => {
    await import("../../src/app.js");
    await wait();
    document.querySelector<HTMLElement>('.rail-btn[data-panel="study-abhidhammavatara"]')!.click();
    await wait();
    const select = document.getElementById("setting-lang") as HTMLSelectElement;
    select.value = select.value === "es" ? "pt" : "es";
    select.dispatchEvent(new Event("change"));
    await wait();
    expect(document.getElementById("reader-avatara")!.style.display).toBe("flex");
  });

  it("writes the study tab into the address when the learner changes tab", async () => {
    await import("../../src/app.js");
    await wait();
    document.querySelector<HTMLElement>('.rail-btn[data-panel="study-abhidhammavatara"]')!.click();
    await wait();
    const tab = document.querySelector<HTMLButtonElement>('#reader-avatara [data-av-tab="game"]');
    if (!tab) throw new Error("study tabs not rendered");
    tab.click();
    await wait();
    expect(window.location.hash).toBe("#/study-abhidhammavatara/game");
  });

  it("routes to the study and to each of its tabs from the address bar", async () => {
    window.location.hash = "#/study-abhidhammavatara";
    await import("../../src/app.js");
    await wait();
    expect(document.getElementById("reader-avatara")!.style.display).toBe("flex");

    for (const tab of ["game", "study", "synthesis", "quest", "anki"]) {
      window.location.hash = `#/study-abhidhammavatara/${tab}`;
      window.dispatchEvent(new HashChangeEvent("hashchange"));
      await wait();
      expect(document.getElementById("reader-avatara")!.style.display).toBe("flex");
    }
  });
});
