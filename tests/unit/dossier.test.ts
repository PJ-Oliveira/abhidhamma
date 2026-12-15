import { describe, it, expect, vi, beforeEach } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  DOSSIERS,
  findDossier,
  clearDossierCache,
  loadAndRenderDossier,
  localizeDossierLangBlocks,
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

  it("registers Sukkhavipassaka & Paññāvimutta and contains all 55 passages, 2 epigraphs, 12 table rows, and 170+ verified links", async () => {
    expect(DOSSIERS.length).toBeGreaterThanOrEqual(1);
    expect(findDossier("sukkhavipassaka")?.title).toBe("Sukkhavipassaka & Paññāvimutta");
    expect(findDossier("nonexistent")).toBeNull();

    const container = document.createElement("div");
    const ctrl = await loadAndRenderDossier("sukkhavipassaka", container, "pt");
    expect(ctrl).not.toBeNull();
    expect(ctrl!.passages).toHaveLength(55);
    expect(ctrl!.passages.map((p) => p.num)).toEqual(
      Array.from({ length: 55 }, (_, i) => i + 1)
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
    expect(cards).toHaveLength(55);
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
    ctrl!.scrollToPassage(55);
    expect(container.querySelector<HTMLElement>('[data-stratum="counter"]')?.hidden).toBe(false);
    expect(container.querySelector('[data-filter="all"]')?.getAttribute("aria-pressed")).toBe("true");
    expect(container.querySelector("#dossier-passage-55")?.classList.contains("seg-flash")).toBe(true);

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

  it("shows the passage 30 (Abhidhammāvatāra-abhinavaṭīkā §1184:3) translation in the selected UI language", async () => {
    const container = document.createElement("div");
    const ctrl = await loadAndRenderDossier("sukkhavipassaka", container, "pt");
    expect(ctrl).not.toBeNull();

    const card = container.querySelector<HTMLElement>("#dossier-passage-30")!;
    expect(card.dataset.passageNum).toBe("30");
    expect(card.querySelector(".dossier-pali-text")?.textContent).toContain("Kāmāvacaradhamme tāva sammasitvā");

    const variants = Array.from(card.querySelectorAll<HTMLElement>(".dossier-eng-text"));
    expect(variants.map((v) => v.lang)).toEqual(["en-GB", "pt-BR", "es"]);
    const visibleText = () =>
      variants.filter((v) => !v.hidden).map((v) => v.textContent?.trim() ?? "");

    // pt is the active UI language: only the Portuguese block is visible
    expect(visibleText()).toHaveLength(1);
    expect(visibleText()[0]).toContain("Em primeiro lugar");
    expect(card.querySelector<HTMLElement>('.dossier-col-label[data-dossier-lang="pt"]')!.hidden).toBe(false);
    expect(card.querySelector<HTMLElement>('.dossier-col-label[data-dossier-lang="en"]')!.hidden).toBe(true);

    ctrl!.localize("es");
    expect(visibleText()).toHaveLength(1);
    expect(visibleText()[0]).toContain("En primer lugar");

    ctrl!.localize("en");
    expect(visibleText()).toHaveLength(1);
    expect(visibleText()[0]).toContain("Firstly, having contemplated");
    expect(card.querySelector<HTMLElement>('.dossier-col-label[data-dossier-lang="en"]')!.hidden).toBe(false);

    // Source link points to the site's own reader (Abhidhammāvatāra Ṭīkā, segment 1033)
    const srcLink = card.querySelector<HTMLAnchorElement>(".dossier-ref-link");
    expect(srcLink?.getAttribute("href")).toBe("#/abhidhammavatara/tika/1?seg=1033");
    expect(srcLink?.getAttribute("target")).toBeNull();

    // Other passages are unaffected: they have no language variants and stay visible
    const other = container.querySelector<HTMLElement>("#dossier-passage-29 .dossier-eng-text")!;
    expect(other.hidden).toBe(false);
    container.remove();
  });

  it("falls back to the English variant when the UI language has none in a group", () => {
    const host = document.createElement("div");
    host.innerHTML = `
      <div class="dossier-root">
        <div class="g"><p data-dossier-lang="en">EN</p><p data-dossier-lang="pt">PT</p></div>
        <div class="g"><p data-dossier-lang="en">EN only</p></div>
      </div>`;
    const root = host.querySelector<HTMLElement>(".dossier-root")!;
    localizeDossierLangBlocks(root, "es");
    const [enA, ptA] = Array.from(root.querySelectorAll<HTMLElement>(".g")[0]!.children) as HTMLElement[];
    const enB = root.querySelectorAll<HTMLElement>(".g")[1]!.children[0] as HTMLElement;
    expect(enA!.hidden).toBe(false);
    expect(ptA!.hidden).toBe(true);
    expect(enB.hidden).toBe(false);

    localizeDossierLangBlocks(root, "pt");
    expect(enA!.hidden).toBe(true);
    expect(ptA!.hidden).toBe(false);
  });
});
