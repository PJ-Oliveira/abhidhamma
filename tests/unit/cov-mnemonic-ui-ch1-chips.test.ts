import { describe, it, expect, afterEach } from "vitest";
import { MnemonicLabUI } from "../../src/mnemonic-lab/ui.js";
import { CANONICAL_CITTAS_121, CANONICAL_CITTAS_89, type CanonicalCitta } from "../../src/mnemonic-lab/data.js";
import { mountLab, click, qa, q, type Lang, settle } from "./cov-mnui-helpers.js";

afterEach(async () => {
  (MnemonicLabUI as any).activeVaultChannel?.close?.();
  await settle();
});

// ── Independent expectations (doctrinal vocabulary, not copied from the UI) ──
const vedanaPali = (c: CanonicalCitta): string =>
  c.bitVedana === 1 ? "Somanassa" : c.bitVedana === 0 ? "Upekkhā" : c.bitVedana === "domanassa" ? "Domanassa" : c.bitVedana === "dukkha" ? "Dukkha" : "Sukha";

const ordinal = (n: number, lang: Lang): string => {
  if (lang === "pt") return `${n}º Jhāna`;
  if (lang === "es") return `${n}.º Jhāna`;
  return `${n}${["", "st", "nd", "rd", "th", "th"][n]} Jhāna`;
};

const hetuPali: Record<string, string> = { ahetuka: "Ahetuka", ekahetuka: "Ekahetuka", dvihetuka: "Dvihetuka", tihetuka: "Tihetuka" };

function chips(host: HTMLElement): string[] {
  return qa(host, ".mnem-rel-chip").map((c) => (c.textContent ?? "").replace(/\s+/g, " ").trim());
}
function chipWith(host: HTMLElement, emoji: string): string | undefined {
  return chips(host).find((t) => t.startsWith(emoji));
}

function seedTarget(ui: MnemonicLabUI, c: CanonicalCitta): void {
  (ui as any).binTargetCitta = c;
  (ui as any).render();
}

describe("Mnemonic Lab UI - Chapter 1 challenge cue chips (level 1) mirror the canonical citta data", () => {
  for (const lang of ["pt", "en", "es"] as const) {
    it(`challenge chips for every one of the 121 cittas (${lang})`, () => {
      const { host, ui } = mountLab(lang, 1);
      click(host, '[data-bin-mode="challenge"]');
      for (const c of CANONICAL_CITTAS_121) {
        seedTarget(ui, c);
        const vedana = chipWith(host, "🌊");
        expect(vedana, `citta ${c.id}`).toMatch(new RegExp(`${vedanaPali(c)}$`));
        const jh = chipWith(host, "🧘");
        if (c.jhanaStage) expect(jh, `citta ${c.id}`).toBe(`🧘 Jhāna: ${ordinal(c.jhanaStage, lang)}`);
        else expect(jh, `citta ${c.id}`).toBeUndefined();
        const hetu = chips(host).find((t) => t.startsWith("🌱"));
        if (c.hetuType) expect(hetu, `citta ${c.id}`).toMatch(new RegExp(`${hetuPali[c.hetuType]}$`));
        else expect(hetu).toBeUndefined();
        expect(chipWith(host, "🏛️")).toMatch(/(Kāmāvacara|Rūpāvacara|Arūpāvacara|Lokuttara)$/);
        expect(chipWith(host, "🧪")).toContain(`${c.totalSangahaCount} cetasikas`);
        if (lang === "pt" && c.id % 13 === 0) break;
      }
    });
  }

  it("canonical data only tags lokuttara cittas with a hetu type (tihetuka); the chip renders exactly that", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-bin-mode="challenge"]');
    const seen = new Set<string>();
    for (const c of CANONICAL_CITTAS_121) {
      if (!c.hetuType || seen.has(c.hetuType)) continue;
      seen.add(c.hetuType);
      seedTarget(ui, c);
      expect(chips(host).find((t) => t.startsWith("🌱"))).toMatch(new RegExp(`${hetuPali[c.hetuType]}$`));
    }
    expect([...seen]).toEqual(["tihetuka"]);
    expect(CANONICAL_CITTAS_121.filter((c) => c.hetuType).every((c) => c.family === "lokuttara")).toBe(true);
  });

  it("explore view: loading each citta by its matrix cell shows its vedana, jhāna ordinal and hetu chips", () => {
    for (const lang of ["pt", "en", "es"] as const) {
      const { host } = mountLab(lang, 1);
      const seen = new Set<string>();
      for (const fam of ["lobha", "dosa", "moha", "ahetuka", "kamasobhana", "rupavacara", "arupavacara", "lokuttara"]) {
        click(host, `[data-bin-family="${fam}"]`);
        for (const cell of qa<HTMLButtonElement>(host, "[data-load-citta]")) {
          const id = Number(cell.dataset.loadCitta);
          const c = CANONICAL_CITTAS_121.find((x) => x.id === id)!;
          const key = `${c.bitVedana}|${c.jhanaStage ?? 0}|${c.hetuType ?? ""}`;
          if (seen.has(key)) continue;
          seen.add(key);
          q<HTMLButtonElement>(host, `[data-load-citta="${id}"]`).click();
          expect(q(host, ".mnem-synth-code").textContent).toContain(`Citta #${id}`);
          expect(chipWith(host, "🌊"), `citta ${id}`).toMatch(new RegExp(`${vedanaPali(c)}$`));
          const jh = chipWith(host, "🧘");
          if (c.jhanaStage) expect(jh).toBe(`🧘 Jhāna: ${ordinal(c.jhanaStage, lang)}`);
          else expect(jh).toBeUndefined();
          const hetu = chips(host).find((t) => t.startsWith("🌱"));
          if (c.hetuType) expect(hetu).toMatch(new RegExp(`${hetuPali[c.hetuType]}$`));
          else expect(hetu).toBeUndefined();
        }
      }
      expect(seen.size).toBeGreaterThan(10);
    }
  });
});

describe("Mnemonic Lab UI - Chapter 1 reverse drill vector card", () => {
  const cogText = (c: CanonicalCitta): string | null => {
    if (c.bitCognitive === 1 || c.bitCognitive === 0) {
      if (c.family === "lobha") return c.bitCognitive === 1 ? "Diṭṭhi-sampayutta" : "Diṭṭhi-vippayutta";
      return c.bitCognitive === 1 ? "Ñāṇa-sampayutta" : "Ñāṇa-vippayutta";
    }
    return { patigha: "Paṭigha-sampayutta", vicikiccha: "Vicikicchā-sampayutta", uddhacca: "Uddhacca-sampayutta" }[c.bitCognitive] ?? null;
  };

  it("renders vedana / cognitive / sankhāra / jhāna / arūpa / magga / hetu chips for every citta", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-nary-drill="reverse"]');
    for (const c of CANONICAL_CITTAS_121) {
      seedTarget(ui, c);
      const card = q(host, ".mnem-reverse-vector-card");
      const txt = (card.textContent ?? "").replace(/\s+/g, " ");
      expect(chipWith(host, "🌊"), `citta ${c.id}`).toMatch(new RegExp(`${vedanaPali(c)}$`));
      const cog = qa(card, ".mnem-rel-chip").find((t) => t.textContent!.includes("🧠"));
      expect(cog?.textContent?.trim().endsWith(cogText(c) ?? "§none§") ?? false, `citta ${c.id}`).toBe(cogText(c) !== null);
      const sank = qa(card, ".mnem-rel-chip").find((t) => t.textContent!.includes("Saṅkhāra:"));
      if (c.bitSankhara === 1) expect(sank?.textContent).toContain("Asaṅkhārika");
      else if (c.bitSankhara === 0) expect(sank?.textContent).toMatch(/Sasaṅkhārika/);
      else expect(sank).toBeUndefined();
      expect(txt.includes("Jhāna: " + c.jhanaStage)).toBe(!!c.jhanaStage);
      expect(txt.includes("Arūpa: #" + c.arupaBase)).toBe(!!c.arupaBase);
      expect(txt.includes("Magga/Phala: #" + c.maggaStage)).toBe(!!c.maggaStage);
      expect(txt.includes("🌱")).toBe(!!c.hetuType);
    }
  });

  it("scope with fewer cittas than choices falls back to the whole enumeration pool (121 and 89)", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-nary-drill="reverse"]');
    // dosa scope has only 2 cittas (< 4 choices) so the pool must fall back to the full enumeration
    (ui as any).binFamilyScope = "dosa";
    seedTarget(ui, CANONICAL_CITTAS_121.find((c) => c.family === "dosa")!);
    let ids = qa<HTMLButtonElement>(host, "[data-reverse-choice]").map((b) => Number(b.dataset.reverseChoice));
    expect(ids.length).toBe(4);
    expect(ids).toContain(CANONICAL_CITTAS_121.find((c) => c.family === "dosa")!.id);
    // The other dosa-mula citta ranks first (same family) so it must appear among distractors
    const dosa = CANONICAL_CITTAS_121.filter((c) => c.family === "dosa").map((c) => c.id);
    expect(dosa.every((id) => ids.includes(id))).toBe(true);
    // 89-mode: every id must be inside the 89 enumeration
    click(host, '[data-nary-drill="encode"]');
    click(host, "#mnem-bin-mode-toggle");
    click(host, '[data-nary-drill="reverse"]');
    (ui as any).binFamilyScope = "dosa";
    seedTarget(ui, CANONICAL_CITTAS_89.find((c) => c.family === "dosa")!);
    ids = qa<HTMLButtonElement>(host, "[data-reverse-choice]").map((b) => Number(b.dataset.reverseChoice));
    expect(ids.length).toBe(4);
    expect(ids.every((id) => CANONICAL_CITTAS_89.some((c) => c.id === id))).toBe(true);
  });

  it("jhāna-aware ranking: for the 1st rūpa-kusala jhāna the 2nd-4th kusala jhānas are the 3 distractors", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-nary-drill="reverse"]');
    (ui as any).binFamilyScope = "rupavacara";
    const t = CANONICAL_CITTAS_121.find((c) => c.family === "rupavacara" && c.jati === "kusala" && c.jhanaStage === 1)!;
    seedTarget(ui, t);
    const ids = qa<HTMLButtonElement>(host, "[data-reverse-choice]").map((b) => Number(b.dataset.reverseChoice)).sort((a, b) => a - b);
    const expected = CANONICAL_CITTAS_121.filter((c) => c.family === "rupavacara" && c.jati === "kusala" && [1, 2, 3, 4].includes(c.jhanaStage!))
      .map((c) => c.id)
      .sort((a, b) => a - b);
    expect(ids).toEqual(expected);
  });
});
