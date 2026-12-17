import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

const indexHtml = readFileSync(resolve(process.cwd(), "index.html"), "utf-8");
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
