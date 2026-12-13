import { describe, it, expect, beforeAll } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";

const ROOT = path.resolve(__dirname, "../..");

describe("SRS, Abhidhamma SRS & Mnemonic Lab Mobile & Desktop Navigation", () => {
  beforeAll(async () => {
    const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    const bodyMatch = html.match(/<body[^>]*>([\s\S]*)<\/body>/);
    document.body.innerHTML = bodyMatch ? bodyMatch[1]! : "";

    global.fetch = async (url: string | URL | globalThis.Request) => {
      const rawUrl = url.toString().replace(/^\.\//, "").replace(/^\//, "").split("?")[0]!;
      const decoded = decodeURIComponent(rawUrl);
      const diskPath = path.join(ROOT, decoded);
      if (fs.existsSync(diskPath) && fs.statSync(diskPath).isFile()) {
        const text = fs.readFileSync(diskPath, "utf8");
        return {
          ok: true,
          status: 200,
          text: async () => text,
          json: async () => JSON.parse(text),
        } as any;
      }
      return {
        ok: true,
        status: 200,
        text: async () => "{}",
        json: async () => ({}),
      } as any;
    };

    await import("../../src/app.js");
    await new Promise((r) => setTimeout(r, 350));
  });

  it("includes only Abhi-Saṅgaha Mnemonic Lab in SRS top bar (without Vocab, Abhidhamma SRS, or Tetris) and canonical rail labels", () => {
    const topBar = document.querySelector("#reader-srs .srs-top-bar");
    expect(topBar).not.toBeNull();

    expect(document.querySelector('.srs-tab-btn[data-srs-mode="vocab"]')).toBeNull();
    expect(document.querySelector('.srs-tab-btn[data-srs-mode="abhidhamma"]')).toBeNull();
    expect(document.querySelector("#srs-full-body")).toBeNull();
    expect(document.querySelector("#srs-abhidhamma-main")).toBeNull();
    expect(document.querySelector('.srs-tab-btn[data-srs-mode="mnemonic"]')).not.toBeNull();
    expect(document.querySelector('.srs-tab-btn[data-srs-mode="tetris"]')).toBeNull();
    expect(document.querySelector('.rail-btn[data-panel="tetris"]')).toBeNull();

    expect(document.querySelector('.rail-btn[data-panel="srs"] .lbl')?.textContent?.trim()).toBe("Abhi-Saṅgaha");
    expect(document.querySelector('.rail-btn[data-panel="study-abhidhammavatara"] .lbl')?.textContent?.trim()).toBe("Abhi-Avatāra");
  });

  it("opens Abhi-Saṅgaha Mnemonic Lab directly when clicking the Abhi-Saṅgaha rail button", async () => {
    const railSrsBtn = document.querySelector<HTMLButtonElement>('.rail-btn[data-panel="srs"]')!;
    railSrsBtn.click();
    await new Promise((r) => setTimeout(r, 50));

    const readerSrs = document.getElementById("reader-srs")!;
    expect(readerSrs.style.display).toBe("flex");

    const mnemonicMain = document.getElementById("srs-mnemonic-main")!;
    expect(mnemonicMain.style.display).toBe("flex");
    expect(mnemonicMain.querySelector(".mnem-lab-root")).not.toBeNull();

    const mnemonicTab = document.querySelector<HTMLButtonElement>('.srs-tab-btn[data-srs-mode="mnemonic"]')!;
    mnemonicTab.click();
    await new Promise((r) => setTimeout(r, 50));
    expect(mnemonicMain.style.display).toBe("flex");
    expect(window.location.hash).toBe("#/srs/mnemonic");
  });

  it("closes the side-panel drawer via #side-panel-close", async () => {
    const railTipiBtn = document.querySelector<HTMLButtonElement>('.rail-btn[data-panel="tipitaka"]')!;
    railTipiBtn.click();
    await new Promise((r) => setTimeout(r, 50));

    const sidePanel = document.getElementById("side-panel")!;
    expect(sidePanel.classList.contains("collapsed")).toBe(false);

    const closeBtn = document.getElementById("side-panel-close") as HTMLButtonElement;
    expect(closeBtn).not.toBeNull();
    closeBtn.click();
    expect(sidePanel.classList.contains("collapsed")).toBe(true);
  });

  it("opens the side-panel drawer when tapping Dictionary or Search on mobile while reading a work", async () => {
    const origW = window.innerWidth;
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 360 });
    try {
      const sidePanel = document.getElementById("side-panel")!;
      sidePanel.classList.add("collapsed");

      const dictBtn = document.querySelector<HTMLButtonElement>('.rail-btn[data-panel="dictionary"]')!;
      dictBtn.click();
      await new Promise((r) => setTimeout(r, 80));
      expect(sidePanel.classList.contains("collapsed")).toBe(false);
    } finally {
      Object.defineProperty(window, "innerWidth", { configurable: true, value: origW });
    }
  });

  it("synchronizes Abhi-Saṅgaha Mnemonic Lab language across EN, PT, and ES from #setting-lang", async () => {
    const langSelect = document.getElementById("setting-lang") as HTMLSelectElement;
    const mnemonicMain = document.getElementById("srs-mnemonic-main")!;

    for (const [lang, expectedNotice] of [
      ["en", "This is not the Abhidhamma itself, but memory aids only."],
      ["es", "Esto no es el Abhidhamma en sí, sino solo una ayuda de memorización."],
      ["pt", "Isto não é o Abhidhamma em si, mas apenas um auxílio de memorização."],
    ] as const) {
      langSelect.value = lang;
      langSelect.dispatchEvent(new Event("change"));
      await new Promise((r) => setTimeout(r, 50));
      expect(mnemonicMain.textContent).toContain("Abhi-Saṅgaha Mnemonic Lab");
      expect(mnemonicMain.textContent).toContain(expectedNotice);
      expect(document.querySelector('.rail-btn[data-panel="srs"] .lbl')?.textContent?.trim()).toBe("Abhi-Saṅgaha");
      expect(document.querySelector('.rail-btn[data-panel="study-abhidhammavatara"] .lbl')?.textContent?.trim()).toBe("Abhi-Avatāra");
    }
  });

  it("navigates via hashchange between #/srs/mnemonic, #/tools/mnemonic, and #/srs directly to Abhi-Saṅgaha Mnemonic Lab", async () => {
    const mnemonicMain = document.getElementById("srs-mnemonic-main")!;
    const readerSrs = document.getElementById("reader-srs")!;

    for (const hash of ["#/srs/mnemonic", "#/tools/mnemonic", "#/srs"]) {
      window.location.hash = hash;
      window.dispatchEvent(new HashChangeEvent("hashchange"));
      await new Promise((r) => setTimeout(r, 30));
      expect(readerSrs.style.display).toBe("flex");
      expect(mnemonicMain.style.display).toBe("flex");
    }
  });
});
