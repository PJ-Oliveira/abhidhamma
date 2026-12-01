import { describe, it, expect, vi, beforeEach } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  DOSSIERS,
  findDossier,
  clearDossierCache,
  loadAndRenderDossier,
} from "../../src/dossier.js";
import { renderTree, markActiveDossierLeaf } from "../../src/tree.js";
import { t } from "../../src/i18n.js";

const ROOT = path.resolve(__dirname, "../..");
const DOSSIER_HTML = fs.readFileSync(
  path.join(ROOT, "data/dossiers/sukkhavipassaka.html"),
  "utf8"
);

describe("Sukkhavipassaka & Paññāvimutta Thematic Dossier", () => {
  beforeEach(() => {
    clearDossierCache();
    global.fetch = vi.fn(async (url: string | URL | Request) => {
      const u = url.toString();
      if (u.includes("data/dossiers/sukkhavipassaka.html")) {
        return new Response(DOSSIER_HTML, { status: 200 });
      }
      return new Response("Not found", { status: 404 });
    }) as any;
  });

  it("registers Sukkhavipassaka & Paññāvimutta and contains all 54 passages, 2 epigraphs, 12 table rows, and 170+ verified links", async () => {
    expect(DOSSIERS.length).toBeGreaterThanOrEqual(1);
    expect(findDossier("sukkhavipassaka")?.title).toBe("Sukkhavipassaka & Paññāvimutta");
    expect(findDossier("nonexistent")).toBeNull();

    const container = document.createElement("div");
    const ctrl = await loadAndRenderDossier("sukkhavipassaka", container, "pt");
    expect(ctrl).not.toBeNull();
    expect(ctrl!.passages).toHaveLength(54);
    expect(ctrl!.passages.map((p) => p.num)).toEqual(
      Array.from({ length: 54 }, (_, i) => i + 1)
    );

    // Verify key passages, epigraphs, table rows, and external links
    expect(container.querySelectorAll(".dossier-epigraph-pali")).toHaveLength(2);
    expect(container.querySelectorAll(".dossier-table tbody tr")).toHaveLength(12);
    const links = Array.from(container.querySelectorAll<HTMLAnchorElement>('a[href^="https://"]'));
    expect(links.length).toBeGreaterThanOrEqual(170);
    for (const a of links) {
      expect(a.target).toBe("_blank");
      expect(a.rel).toContain("noopener");
      expect(a.rel).toContain("noreferrer");
    }

    // Verify every card has Pāli, English, title, reference, and at least one source link
    const cards = Array.from(container.querySelectorAll<HTMLElement>(".dossier-passage-card"));
    expect(cards).toHaveLength(54);
    for (const card of cards) {
      expect(card.querySelector("h3")?.textContent?.trim().length).toBeGreaterThan(3);
      expect(card.querySelector(".dossier-pali-text")?.textContent?.trim().length).toBeGreaterThan(20);
      expect(card.querySelector(".dossier-eng-text")?.textContent?.trim().length).toBeGreaterThan(20);
      expect(card.querySelectorAll(".dossier-ref-link").length).toBeGreaterThanOrEqual(1);
    }
  });

  it("filters strata with aria-pressed state, adjusts font size with clamping, supports keyboard toolbar navigation, localizes chrome, and scrolls to passages", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const ctrl = await loadAndRenderDossier("sukkhavipassaka", container, "pt");
    expect(ctrl).not.toBeNull();

    const root = container.querySelector<HTMLElement>(".dossier-root")!;
    const status = container.querySelector<HTMLElement>("#dossier-status")!;

    // Localized PT chrome initially
    expect(container.querySelector('[data-filter="all"]')?.textContent).toBe(t("dossierFilterAll", "pt"));

    // Filter to Abhidhamma Piṭaka (4)
    const abhiBtn = container.querySelector<HTMLButtonElement>('[data-filter="abhidhamma"]')!;
    abhiBtn.click();
    expect(abhiBtn.getAttribute("aria-pressed")).toBe("true");
    expect(container.querySelector('[data-filter="all"]')?.getAttribute("aria-pressed")).toBe("false");
    expect(container.querySelector<HTMLElement>('[data-stratum="sutta"]')?.hidden).toBe(true);
    expect(container.querySelector<HTMLElement>('[data-stratum="abhidhamma"]')?.hidden).toBe(false);
    expect(status.textContent).toBe(t("dossierFilterAbhidhamma", "pt"));

    // Jumping to a passage in a hidden stratum restores all strata and flashes card
    ctrl!.scrollToPassage(54);
    expect(container.querySelector<HTMLElement>('[data-stratum="counter"]')?.hidden).toBe(false);
    expect(container.querySelector('[data-filter="all"]')?.getAttribute("aria-pressed")).toBe("true");
    expect(container.querySelector("#dossier-passage-54")?.classList.contains("seg-flash")).toBe(true);

    // Font controls clamp between 15px and 24px
    const incBtn = container.querySelector<HTMLButtonElement>("#dossier-font-inc")!;
    const decBtn = container.querySelector<HTMLButtonElement>("#dossier-font-dec")!;
    const resetBtn = container.querySelector<HTMLButtonElement>("#dossier-font-reset")!;
    incBtn.click();
    expect(root.style.getPropertyValue("--dossier-font-size")).toBe("19px");
    resetBtn.click();
    expect(root.style.getPropertyValue("--dossier-font-size")).toBe("18px");
    for (let i = 0; i < 10; i++) decBtn.click();
    expect(root.style.getPropertyValue("--dossier-font-size")).toBe("15px");
    for (let i = 0; i < 15; i++) incBtn.click();
    expect(root.style.getPropertyValue("--dossier-font-size")).toBe("24px");

    // Keyboard roving tabindex fallback on toolbar
    const toolbar = container.querySelector<HTMLElement>(".dossier-toolbar")!;
    const firstBtn = toolbar.querySelector<HTMLButtonElement>("button")!;
    firstBtn.focus();
    toolbar.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(document.activeElement).not.toBe(firstBtn);
    toolbar.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
    expect(document.activeElement).toBe(firstBtn);
    toolbar.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
    expect(document.activeElement).toBe(incBtn);
    toolbar.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    expect(document.activeElement).toBe(resetBtn);

    // Switch localization to ES and EN
    ctrl!.localize("es");
    expect(container.querySelector('[data-filter="all"]')?.textContent).toBe(t("dossierFilterAll", "es"));
    ctrl!.localize("en");
    expect(container.querySelector('[data-filter="all"]')?.textContent).toBe(t("dossierFilterAll", "en"));

    container.remove();
  });

  it("renders thematic dossiers group in tree and marks active dossier leaf", () => {
    const manifest: any = {
      groups: {
        abhidhamma: [
          {
            id: "dhammasangani",
            title: "Dhammasaṅgaṇī",
            parts: { mula: { label: "Mūla", files: ["mula__0.json"], toc: [], count: 1 } },
          },
        ],
      },
    };
    const tree = document.createElement("div");
    const onSelect = vi.fn();
    const onSelectDossier = vi.fn();
    renderTree(manifest, tree, onSelect, onSelectDossier);

    const dossierLeaf = tree.querySelector<HTMLElement>('.node-label.leaf[data-dossier-id="sukkhavipassaka"]');
    expect(dossierLeaf).not.toBeNull();
    dossierLeaf!.click();
    expect(onSelectDossier).toHaveBeenCalledWith("sukkhavipassaka");

    markActiveDossierLeaf(tree, "sukkhavipassaka");
    expect(dossierLeaf!.classList.contains("leaf-active")).toBe(true);
  });

  it("returns null for unknown dossier id and throws on fetch failure", async () => {
    const container = document.createElement("div");
    expect(await loadAndRenderDossier("missing", container, "en")).toBeNull();

    global.fetch = vi.fn(async () => new Response("Err", { status: 500 })) as any;
    await expect(loadAndRenderDossier("sukkhavipassaka", container, "en")).rejects.toThrow("HTTP 500");
  });
});
