/**
 * Regression tests for the December-2026 technical/philological audit.
 * Each describe block maps to one entry of docs/AUDIT_2026-12_en.md.
 */
import { searchIndexFiles, searchResponse } from "./search-index-helper.js";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { buildSectionBodyAndToc, toRoman } from "../../src/export.js";
import {
  loadAnkiStats,
  localDayString,
  previousLocalDayString,
  createInitialAnkiStats,
  STORAGE_STATS_KEY,
} from "../../src/abhidhamma-srs/scheduler.js";
import { makeActivatable } from "../../src/a11y.js";
import { renderTree } from "../../src/tree.js";
import { loadAndRenderDossier, clearDossierCache } from "../../src/dossier.js";
import { t } from "../../src/i18n.js";
import { initSearchPanel } from "../../src/search.js";
import { lookupPali } from "../../src/dictionary.js";
import { settings } from "../../src/state.js";
import type { Segment } from "../../src/types.js";

const ROOT = path.resolve(__dirname, "../..");
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), "utf8");

function seg(id: number, rend: string, pali: string, pt = ""): Segment {
  return { id, rend, paranum: null, pali, en: "", pt, es: "" } as unknown as Segment;
}

// ── 1. Export: recurring chapter titles ─────────────────────────────────────
describe("Export TOC: recurring chapter titles are disambiguated", () => {
  it("toRoman formats small integers and falls back to digits out of range", () => {
    expect(toRoman(2)).toBe("II");
    expect(toRoman(4)).toBe("IV");
    expect(toRoman(9)).toBe("IX");
    expect(toRoman(14)).toBe("XIV");
    expect(toRoman(0)).toBe("0");
    expect(toRoman(4000)).toBe("4000");
  });

  it("qualifies the 2nd/3rd occurrence of an identical chapter label and leaves the 1st untouched", () => {
    const segs = [
      seg(1, "chapter", "1. Paṭhamo paricchedo"),
      seg(2, "bodytext", "texto"),
      seg(3, "chapter", "Nāmarūpaparicchedo"),
      seg(4, "chapter", "1. Paṭhamo paricchedo"),
      seg(5, "chapter", "1. Paṭhamo paricchedo"),
      seg(6, "chapter", "2. Dutiyo paricchedo"),
    ];
    const { chapters } = buildSectionBodyAndToc(segs, "pali+pt", new Map(), "p", "", false);
    expect(chapters.map((c) => c.label)).toEqual([
      "1. Paṭhamo paricchedo",
      "Nāmarūpaparicchedo",
      "1. Paṭhamo paricchedo (II)",
      "1. Paṭhamo paricchedo (III)",
      "2. Dutiyo paricchedo",
    ]);
    // anchors stay unique
    const ids = chapters.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("still collapses consecutive running 'title' headers (no regression of existing behaviour)", () => {
    const segs = [
      seg(1, "title", "Vaggo"),
      seg(2, "title", "Vaggo"),
      seg(3, "bodytext", "x"),
    ];
    const { chapters } = buildSectionBodyAndToc(segs, "pali", new Map(), "p", "", false);
    expect(chapters).toHaveLength(1);
    expect(chapters[0]!.label).toBe("Vaggo");
  });

  it("keeps labels unique across a part that contains no repetition", () => {
    const segs = [seg(1, "chapter", "A"), seg(2, "chapter", "B"), seg(3, "chapter", "C")];
    const { chapters } = buildSectionBodyAndToc(segs, "pali", new Map(), "p", "", false);
    expect(chapters.map((c) => c.label)).toEqual(["A", "B", "C"]);
  });

  it("EPUB stylesheet no longer doubles the page margin on <html>", () => {
    const src = read("src/export.ts");
    expect(src).toMatch(/html\s*\{\s*margin:\s*0;\s*\}/);
  });
});

// ── 2. SRS: local calendar day instead of UTC ───────────────────────────────
describe("SRS day boundary uses the local calendar day", () => {
  beforeEach(() => localStorage.clear());

  it("localDayString / previousLocalDayString are calendar based", () => {
    const late = new Date(2026, 0, 1, 23, 30).getTime(); // 23:30 local, may already be Jan 2 in UTC
    expect(localDayString(late)).toBe("2026-01-01");
    expect(previousLocalDayString(late)).toBe("2025-12-31");
    const early = new Date(2026, 2, 1, 0, 5).getTime();
    expect(previousLocalDayString(early)).toBe("2026-02-28");
  });

  it("keeps the same-day counters at 23:30 local time (the UTC rollover used to reset them)", () => {
    const late = new Date(2026, 5, 10, 23, 30).getTime();
    localStorage.setItem(
      STORAGE_STATS_KEY,
      JSON.stringify({ totalReviewed: 9, reviewedToday: 4, correctToday: 3, newStudiedToday: 2, streak: 5, lastSessionDate: localDayString(late) })
    );
    const stats = loadAnkiStats(late);
    expect(stats.newStudiedToday).toBe(2);
    expect(stats.reviewedToday).toBe(4);
    expect(stats.streak).toBe(5);
  });

  it("continues the streak when the last session was local 'yesterday', resets daily counters", () => {
    const now = new Date(2026, 5, 10, 8, 0).getTime();
    localStorage.setItem(
      STORAGE_STATS_KEY,
      JSON.stringify({ totalReviewed: 9, reviewedToday: 4, correctToday: 3, newStudiedToday: 2, streak: 5, lastSessionDate: "2026-06-09" })
    );
    const stats = loadAnkiStats(now);
    expect(stats.streak).toBe(5);
    expect(stats.newStudiedToday).toBe(0);
    expect(stats.lastSessionDate).toBe("2026-06-10");
    expect(createInitialAnkiStats("2026-06-10").streak).toBe(0);
  });

  it("recovers from corrupted stats payloads instead of producing NaN", () => {
    const now = Date.now();
    for (const raw of ["null", "42", "[]", '{"lastSessionDate":"' + localDayString(now) + '"}']) {
      localStorage.setItem(STORAGE_STATS_KEY, raw);
      const s = loadAnkiStats(now);
      for (const v of [s.totalReviewed, s.reviewedToday, s.correctToday, s.newStudiedToday, s.streak]) {
        expect(Number.isFinite(v)).toBe(true);
      }
      expect(s.lastSessionDate).toBe(localDayString(now));
    }
  });

  it("vocabulary SRS (srs.ts) no longer derives 'today' from toISOString", () => {
    const src = read("src/srs.ts");
    expect(src).not.toMatch(/toISOString\(\)\.slice\(0,\s*10\)/);
    const sched = read("src/abhidhamma-srs/scheduler.ts");
    expect(sched).not.toMatch(/toISOString\(\)\.slice\(0,\s*10\)/);
  });
});

// ── 3. SRS UI: dataset shape + progress counter ─────────────────────────────
describe("SRS UI robustness", () => {
  it("Abhidhamma SRS rejects a malformed dataset shape (falls into the error UI)", () => {
    const src = read("src/abhidhamma-srs/ui.ts");
    expect(src).toMatch(/Array\.isArray\(dataset\.chapters\)/);
    expect(src).toMatch(/Array\.isArray\(dataset\.cards\)/);
  });

  it("vocabulary SRS progress counter lives outside the clipped 6px progress bar", async () => {
    localStorage.clear();
    (window as any)._srsCards = [];
    const { initSrsPanel } = await import("../../src/srs.js");
    const container = document.createElement("div");
    document.body.appendChild(container);
    initSrsPanel(container);
    const text = container.querySelector(".srs-progress-text");
    expect(text).not.toBeNull();
    expect(container.querySelector(".srs-progress-wrap .srs-progress-text")).toBeNull();
    expect(text!.parentElement).toBe(container);
  });

  it("vocabulary stats survive 'null' / wrong-shape storage", async () => {
    const { loadStats } = await import("../../src/srs.js");
    for (const raw of ["null", "[]", "7"]) {
      localStorage.setItem("atp.srs.stats.v1", raw);
      const s = loadStats();
      expect(s.totalReviewed).toBe(0);
      expect(s.streak).toBe(0);
    }
  });
});

// ── 4. state.ts: corrupted localStorage ─────────────────────────────────────
describe("state.ts tolerates valid JSON of the wrong shape", () => {
  it("getHistory/getBookmarks return [] for 'null' and '{}' payloads", async () => {
    const state = await import("../../src/state.js");
    localStorage.setItem("atp.history.v1", "null");
    localStorage.setItem("atp.bookmarks.v1", "{}");
    expect(state.getHistory()).toEqual([]);
    expect(state.getBookmarks()).toEqual([]);
    localStorage.setItem("atp.history.v1", "{}");
    expect(state.getHistory()).toEqual([]);
  });
});

// ── 5. Keyboard accessibility ───────────────────────────────────────────────
describe("keyboard operability of clickable divs", () => {
  it("makeActivatable adds tabindex/role and maps Enter/Space to click", () => {
    const el = document.createElement("div");
    const onClick = vi.fn();
    el.addEventListener("click", onClick);
    makeActivatable(el);
    expect(el.tabIndex).toBe(0);
    expect(el.getAttribute("role")).toBe("button");
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    el.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("does not override an explicit tabindex/role and ignores bubbled keys from children", () => {
    const el = document.createElement("div");
    el.setAttribute("role", "link");
    el.tabIndex = -1;
    const child = document.createElement("button");
    el.appendChild(child);
    const onClick = vi.fn();
    el.addEventListener("click", onClick);
    makeActivatable(el);
    expect(el.getAttribute("role")).toBe("link");
    expect(el.tabIndex).toBe(-1);
    child.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(onClick).not.toHaveBeenCalled();
  });

  it("tree work and part nodes are focusable", () => {
    const container = document.createElement("div");
    const manifest = {
      groups: {
        abhidhamma: [
          {
            id: "w1",
            title: "Work 1",
            parts: { mula: { label: "Mūla", files: ["a.json"], toc: [] }, attha: { label: "Aṭṭhakathā", files: ["b.json"], toc: [] } },
          },
        ],
      },
    } as any;
    renderTree(manifest, container, vi.fn(), vi.fn());
    const labels = container.querySelectorAll<HTMLElement>(".node-label");
    expect(labels.length).toBeGreaterThanOrEqual(3);
    labels.forEach((l) => {
      expect(l.tabIndex).toBe(0);
      expect(l.getAttribute("role")).toBe("button");
    });
  });
});

// ── 6. Dossier: stale fetch guard ───────────────────────────────────────────
describe("dossier loader does not clobber the reader after navigation", () => {
  beforeEach(() => {
    clearDossierCache();
    global.fetch = vi.fn(async () => new Response('<div class="dossier-root">DOSSIER</div>', { status: 200 })) as any;
  });
  afterEach(() => clearDossierCache());

  it("returns null and leaves the container untouched when the request became stale", async () => {
    const container = document.createElement("div");
    container.innerHTML = "<p>reader content</p>";
    const ctrl = await loadAndRenderDossier("sukkhavipassaka", container, "en", null, () => true);
    expect(ctrl).toBeNull();
    expect(container.innerHTML).toBe("<p>reader content</p>");
  });

  it("renders normally when the guard is absent or false (backward compatible)", async () => {
    const c1 = document.createElement("div");
    await loadAndRenderDossier("sukkhavipassaka", c1, "en", null);
    expect(c1.innerHTML).toContain("DOSSIER");
    const c2 = document.createElement("div");
    await loadAndRenderDossier("sukkhavipassaka", c2, "en", null, () => false);
    expect(c2.innerHTML).toContain("DOSSIER");
  });
});

// ── 7. Prototype-key lookups ────────────────────────────────────────────────
describe("prototype member names are treated as ordinary (missing) words", () => {
  it("search: a query equal to an Object.prototype member does not throw", async () => {
    const files = searchIndexFiles([{ words: "citta" }]);
    vi.stubGlobal("fetch", async (url: string) => searchResponse(url, files));
    const input = document.createElement("input");
    const results = document.createElement("div");
    initSearchPanel(input, results, vi.fn());
    input.value = "constructor";
    input.dispatchEvent(new Event("input"));
    await new Promise((r) => setTimeout(r, 450));
    // either "no results" or an empty list — but never a stuck loading state / thrown error
    expect(results.textContent).not.toMatch(/\.\.\.|…$/);
    expect(results.querySelectorAll(".side-item").length).toBe(0);
    vi.unstubAllGlobals();
  });

  it("dictionary: lookupPali('constructor') resolves to null", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) => {
        if (url.includes("pali_core.json")) return Promise.resolve({ ok: true, json: () => Promise.resolve({ entries: [{ h: "citta", freq: 1, pct: 1, senses: [{ id: "1", pos: "n", en: "mind", pt: "consciência", es: "conciencia" }] }], roots: {}, forms: { cittassa: "citta" } }) });
        if (url.includes("common_pali.json")) return Promise.resolve({ ok: true, json: () => Promise.resolve({ entries: [] }) });
        return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
      })
    );
    await expect(lookupPali("constructor")).resolves.toBeNull();
    await expect(lookupPali("toString")).resolves.toBeNull();
    vi.unstubAllGlobals();
  });
});

// ── 8. Router: malformed chunk index ────────────────────────────────────────
describe("router guards against a non-numeric chunk index", () => {
  it("parseHash coerces NaN to chunk 0", () => {
    const src = read("src/app.ts");
    expect(src).toMatch(/Number\.isFinite\(parsedChunk\)\s*\?\s*Math\.trunc\(parsedChunk\)\s*:\s*0/);
  });
});

// ── 9. Static assets: a11y, contrast, service worker ────────────────────────
function lum(hex: string): number {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const f = (c: number): number => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!);
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe("index.html / CSS accessibility", () => {
  const html = read("index.html");
  const css = read("css/style.css");

  it("every rail button has an accessible name and a decorative (aria-hidden) icon", () => {
    const buttons = html.match(/<button class="rail-btn[^>]*>[\s\S]*?<\/button>/g) ?? [];
    expect(buttons.length).toBe(7);
    for (const b of buttons) {
      // "Config." is an abbreviation of its title: there the visible text is the name (WCAG 2.5.3, label in name).
      if (b.includes('data-panel="settings"')) expect(b).not.toContain("aria-label");
      else expect(b).toMatch(/data-i18n-aria-label="[^"]+" aria-label="[^"]+"/);
      expect(b).toMatch(/<span class="lbl" data-i18n="[^"]+">[^<]+<\/span>/);
      expect(b).toMatch(/<span class="icon" aria-hidden="true">/);
    }
  });

  it("font-size buttons are labelled and translated in all UI languages", () => {
    expect(html).toMatch(/id="font-dec"[^>]*aria-label=/);
    expect(html).toMatch(/id="font-inc"[^>]*aria-label=/);
    for (const lang of ["pt", "en", "es"] as const) {
      expect(t("fontDecrease", lang)).not.toBe("fontDecrease");
      expect(t("fontIncrease", lang)).not.toBe("fontIncrease");
    }
  });

  it("accent / muted text colors meet WCAG AA (4.5:1) on every theme surface", () => {
    const v = (name: string): string => new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css)![1]!;
    for (const bg of ["bg", "bg-panel", "bg-content", "accent-soft"]) {
      expect(contrast(v("accent"), v(bg))).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(v("text-muted"), v("accent-soft"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(v("translation-bar"), v("bg-content"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast("#ffffff", v("accent"))).toBeGreaterThanOrEqual(4.5);
  });

  it("rating buttons and install button use AA-compliant backgrounds with white text", () => {
    for (const bg of ["#b45309", "#1e8449", "#1f6fa5", "#a04000", "#2e7d32"]) {
      expect(contrast("#ffffff", bg)).toBeGreaterThanOrEqual(4.5);
      expect(css + html).toContain(bg);
    }
  });

  it("defines reduced-motion and coarse-pointer rules and keeps the SRS card wrap from shrinking", () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    expect(css).toMatch(/@media \(pointer: coarse\)/);
    expect(css).toMatch(/\.srs-card-wrap\s*\{[^}]*flex-shrink:\s*0/);
  });
});

describe("service worker consistency", () => {
  const sw = read("service-worker.js");

  it("SW cache name equals the app-side offline cache name (mismatch deletes the SW cache on every load)", () => {
    const swName = /const CACHE_NAME = '([^']+)'/.exec(sw)![1];
    const appName = /APP_OFFLINE_CACHE_NAME = "([^"]+)"/.exec(read("src/abhidhamma-srs/offline-store.ts"))![1];
    expect(swName).toBe(appName);
  });

  it("every precached local asset exists on disk", () => {
    const block = /CORE_ASSETS\s*=\s*\[([\s\S]*?)\];/.exec(sw)![1]!;
    const paths = [...block.matchAll(/'(\.\/[^']+)'/g)].map((m) => m[1]!).filter((p) => !p.includes("?"));
    expect(paths.length).toBeGreaterThan(50);
    const missing = paths.filter((p) => p !== "./" && !fs.existsSync(path.join(ROOT, p)));
    expect(missing).toEqual([]);
  });

  it("precaches the new a11y module", () => {
    expect(sw).toContain("./js/a11y.js");
  });
});

// ── 10. Philological (PT-BR) corrections in src/ ────────────────────────────
describe("PT-BR terminology in src/ follows docs/09 (kb) glossary", () => {
  const nary = read("src/mnemonic-lab/nary-chapters-data.ts");

  it("moha is 'Ilusão', amoha 'Não-Ilusão' (never Delusão/Ignorância)", () => {
    expect(nary).toContain('pt: "Ilusão (Moha)"');
    expect(nary).toContain("Não-Ilusão (Paññindriya / Amoha)");
    expect(nary).not.toMatch(/pt: "[^"]*Delusão/);
  });

  it("lobha is 'Avidez', dosa 'Aversão', jīvitindriya 'Faculdade Vital' (no 'psíquica')", () => {
    expect(nary).toContain('pt: "Avidez (Lobha)"');
    expect(nary).toContain('pt: "Aversão (Dosa / Paṭigha)"');
    expect(nary).toContain('pt: "Faculdade Vital (Jīvitindriya)"');
    expect(nary).not.toMatch(/pt: "[^"]*Psíquica/);
  });

  it("citta stays 'Citta' (never 'consciência' / 'mente') in debate/logic PT strings", () => {
    const deb = read("src/ai-feature/debate-scenarios.ts");
    const log = read("src/ontology/kathavatthu_logic.ts");
    expect(deb).toContain("Se o Citta fosse eterno");
    expect(deb).toContain("De acordo com a Aṭṭhakathā");
    expect(log).toContain("Se o Citta é eterno");
    expect(log).not.toContain("Se o Citta (Mente)");
    expect(log).not.toContain("Se o Citta (Consciência)");
  });

  it("no non-word 'comentarial' remains in PT UI/export labels", () => {
    expect(t("dossierSubtitle", "pt")).not.toMatch(/comentariai/i);
    expect(t("dossierFurtherTitle", "pt")).not.toMatch(/Comentariai/);
    expect(read("src/export.ts")).not.toContain("Introdução Comentarial");
  });

  it("SRS 'due' label avoids the calque 'Devidas'", () => {
    expect(read("src/abhidhamma-srs/ui.ts")).toContain('dueNow: "Pendentes Agora"');
  });
});

// keep a reference so unused-import lint stays quiet when settings is only needed for side effects
void settings;

// ── 11. Level-2 follow-ups ──────────────────────────────────────────────────
describe("level-2 follow-ups", () => {
  it("reader: a segment without translation stays bookmarkable when Pāli is hidden", async () => {
    const { renderSegments } = await import("../../src/reader.js");
    const container = document.createElement("div");
    const segs = [{ id: 1, rend: "bodytext", pali: "Evaṃ me sutaṃ", en: "", pt: "", es: "" }] as any;
    renderSegments(segs, container, { showPaliOverride: false, showTranslationOverride: true, effectiveLang: "pt" });
    const line = container.querySelector<HTMLElement>(".translation-line")!;
    expect(line.querySelector(".bookmark-toggle")).not.toBeNull();
    expect(line.style.display).not.toBe("none");
  });

  it("reader: with Pāli visible an empty translation line is still hidden (unchanged behaviour)", async () => {
    const { renderSegments } = await import("../../src/reader.js");
    const container = document.createElement("div");
    const segs = [{ id: 1, rend: "bodytext", pali: "Evaṃ me sutaṃ", en: "", pt: "", es: "" }] as any;
    renderSegments(segs, container, { showPaliOverride: true, showTranslationOverride: true, effectiveLang: "pt" });
    expect(container.querySelector<HTMLElement>(".translation-line")!.style.display).toBe("none");
  });

  it("offline button is offered on browsers without beforeinstallprompt (Safari/Firefox)", () => {
    const src = read("src/app.ts");
    expect(src).toMatch(/!\('onbeforeinstallprompt' in window\)/);
  });

  it("debate pill is lifted above the bottom navigation bar on phones, the only screens that have one", () => {
    const css = read("css/style.css");
    // the rail becomes a bottom bar up to 600 px; the pill is lifted at the same breakpoint
    expect(css).toMatch(/@media \(max-width: 600px\) \{\s*#btn-toggle-interlocutor \{ bottom: 68px; \}/);
  });

  it("vocabulary.json: unique ids, no single-character 'compounds' arrays, no English 'common' placeholder", () => {
    const d = JSON.parse(read("data/srs/vocabulary.json"));
    const ids = d.cards.map((c: any) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(d.cards.length).toBe(d.meta.count);
    for (const c of d.cards) {
      if (Array.isArray(c.compounds)) expect(c.compounds.every((x: string) => x.length > 1)).toBe(true);
      expect(c.usage).not.toBe("common");
    }
  });

  it("vocabulary_blocks.md: sukhuma-rūpa count and kusala policy are documented correctly", () => {
    const md = read("data/dictionary/vocabulary_blocks.md");
    expect(md).toContain("52 + 16 + 1 = 69");
    expect(md).not.toContain("psicologicamente saudável");
    expect(md).toContain("conservar *kusala* / *akusala* sem tradução");
  });
});

// ── 12. Data integrity after the PT regeneration ────────────────────────────
describe("pali_core.json Portuguese glosses", () => {
  const core = JSON.parse(read("data/dictionary/pali_core.json"));
  const glosses: Array<{ h: string; pt: string }> = core.entries.flatMap((e: any) =>
    e.senses.map((s: any) => ({ h: e.h, pt: s.pt as string }))
  );
  const ENGLISH = new Set(
    "the thing with together basis type work stage reason deed personal having being making doing into upon through without within their his her its they who whom what where when while which that this from belonging relating connected".split(" ")
  );

  it("keeps structure: 31,922 entries, every sense has a non-empty pt", () => {
    expect(core.entries.length).toBe(31922);
    expect(glosses.every((g) => typeof g.pt === "string" && g.pt.length > 0)).toBe(true);
  });

  it("contains no leftover English words", () => {
    const bad = glosses.filter((g) => (g.pt.toLowerCase().match(/\p{L}+/gu) ?? []).some((t) => ENGLISH.has(t)));
    expect(bad.map((b) => `${b.h}: ${b.pt}`)).toEqual([]);
  });

  it("uses PT-BR orthography and correct gender for feminine technical nouns", () => {
    const FEM = "mente|condição|qualidade|doutrina|prática|ação|realidade";
    const gender = new RegExp(`(?<![\\p{L}])(o|do|no|um|pelo|ao) (${FEM})(?![\\p{L}])`, "u");
    expect(glosses.filter((g) => gender.test(g.pt)).map((g) => g.h)).toEqual([]);
    expect(glosses.filter((g) => /\bacç|\bactiv|\bassumpç|salutare\b/i.test(g.pt)).map((g) => g.h)).toEqual([]);
  });
});

describe("corpus Portuguese: known corruptions are gone", () => {
  it("no corrupted tokens remain in any chunk", () => {
    const works = path.join(ROOT, "data/works");
    const corrupted = /\b(qualquendo|mulhendo|lídendo|nenhoutr[oa]s?|algoutr[oa]s?|defilezas|deflições|deforções|defileções|Opponent|Origenação)\b/;
    const offenders: string[] = [];
    for (const w of fs.readdirSync(works)) {
      const dir = path.join(works, w);
      if (!fs.statSync(dir).isDirectory()) continue;
      for (const f of fs.readdirSync(dir)) {
        if (!f.endsWith(".json")) continue;
        const segs = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
        if (!Array.isArray(segs)) continue;
        for (const s of segs) if (s && typeof s.pt === "string" && corrupted.test(s.pt)) offenders.push(`${w}/${f}#${s.id}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
