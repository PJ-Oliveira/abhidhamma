import { describe, it, expect, afterEach } from "vitest";
import { MnemonicLabUI } from "../../src/mnemonic-lab/ui.js";
import { CANONICAL_CITTAS_89 } from "../../src/mnemonic-lab/data.js";
import { CHEMICAL_CHALLENGE_CITTA_IDS, evaluateChemicalSynthesis } from "../../src/mnemonic-lab/engine.js";
import { mountLab, qa, q, click, settle } from "./cov-mnui-helpers.js";

afterEach(async () => {
  (MnemonicLabUI as any).activeVaultChannel?.close?.();
  await settle();
});

const challengeCittas = CHEMICAL_CHALLENGE_CITTA_IDS.map((id) => CANONICAL_CITTAS_89.find((c) => c.id === id)!);

/** Opens alchemy with a chosen target and ingredient set, then clicks verify through the UI. */
function alchemy(targetId: number, ids: number[], level: 1 | 2 | 3 = 1) {
  const { host, ui } = mountLab("pt", level);
  click(host, "#mnem-tab-periodic");
  click(host, '[data-per-mode="alchemy"]');
  (ui as any).chemTargetCitta = CANONICAL_CITTAS_89.find((c) => c.id === targetId)!;
  (ui as any).activeChemSet = new Set(ids);
  (ui as any).render();
  click(host, "#mnem-chem-verify");
  return { host, ui };
}

const FIXED_MSG = "✅ Síntese Perfeita (Núcleo Fixo / Niyata)!";
const FULL_MSG = "✅ Síntese Perfeita (Saṅgaha-naya Completo)!";
const MISSING = "Faltam cetasikas obrigatórios (fixos):";
const EXTRA = "Cetasikas incompatíveis com este Citta:";

describe("Mnemonic Lab UI - alchemy verification outcomes", () => {
  it("fixed core only: valid, announces the fixed-core success and records a correct attempt", () => {
    const t = challengeCittas.find((c) => c.optionalCetasikas.length > 0 && evaluateChemicalSynthesis(c, new Set(c.fixedCetasikas)).isValidConfiguration)!;
    expect(t).toBeDefined();
    const { host, ui } = alchemy(t.id, [...t.fixedCetasikas]);
    const fb = q(host, ".mnem-feedback-ok");
    expect(fb.textContent).toContain(FIXED_MSG);
    expect(fb.textContent).not.toContain(FULL_MSG);
    expect((ui as any).progress.masteredPeriodic[`chem:${t.id}`]).toBe(1);
  });

  it("fixed + all optional: announces the full Saṅgaha success", () => {
    const t = challengeCittas.find((c) => c.optionalCetasikas.length > 0 && evaluateChemicalSynthesis(c, new Set([...c.fixedCetasikas, ...c.optionalCetasikas])).isExactFullSangahaMatch && evaluateChemicalSynthesis(c, new Set([...c.fixedCetasikas, ...c.optionalCetasikas])).isValidConfiguration)!;
    expect(t).toBeDefined();
    const { host } = alchemy(t.id, [...t.fixedCetasikas, ...t.optionalCetasikas]);
    const fb = q(host, ".mnem-feedback-ok");
    expect(fb.textContent).toContain(FULL_MSG);
  });

  it("citta without optional cetasikas: fixed set is already the full Saṅgaha (full message)", () => {
    const t = challengeCittas.find((c) => c.optionalCetasikas.length === 0)!;
    expect(t).toBeDefined();
    const { host } = alchemy(t.id, [...t.fixedCetasikas]);
    expect(q(host, ".mnem-feedback-ok").textContent).toContain(FULL_MSG);
  });

  it("valid mix with simultaneous optional members shows the Aniyata/Ekekavavasena note", () => {
    let pick: { t: (typeof challengeCittas)[number]; ids: number[] } | null = null;
    for (const t of challengeCittas) {
      const allowed = [...t.fixedCetasikas, ...t.optionalCetasikas];
      const ev = evaluateChemicalSynthesis(t, new Set(allowed));
      if (ev.isValidConfiguration && ev.simultaneousOptionalNote) {
        pick = { t, ids: allowed };
        break;
      }
    }
    expect(pick, "some challenge citta admits simultaneous optionals without collision").not.toBeNull();
    const { host } = alchemy(pick!.t.id, pick!.ids);
    const fb = q(host, ".mnem-feedback-ok");
    expect(q(fb, ".mnem-opt-note").textContent).toContain("Nota Canônica (Aniyata / Ekekavavasena)");
  });

  it("a valid mix WITHOUT simultaneous optionals shows no optional note", () => {
    const t = challengeCittas.find((c) => evaluateChemicalSynthesis(c, new Set(c.fixedCetasikas)).isValidConfiguration)!;
    const { host } = alchemy(t.id, [...t.fixedCetasikas]);
    expect(host.querySelector(".mnem-opt-note")).toBeNull();
  });

  it("missing fixed cetasikas only: lists them and does not show the forbidden section", () => {
    const t = challengeCittas.find((c) => c.fixedCetasikas.length > 1)!;
    const keep = t.fixedCetasikas.slice(1);
    const { host, ui } = alchemy(t.id, [...keep]);
    const fb = q(host, ".mnem-feedback-err");
    expect(fb.textContent).toContain(MISSING);
    expect(fb.textContent).not.toContain(EXTRA);
    expect((ui as any).progress.masteredPeriodic[`chem:${t.id}`] ?? 0).toBe(0);
    expect((ui as any).progress.missedQueue).toContain(`chem:${t.id}`);
  });

  it("forbidden extras only: lists them and does not show the missing section", () => {
    const t = challengeCittas.find((c) => {
      const allowed = new Set([...c.fixedCetasikas, ...c.optionalCetasikas]);
      return [...Array(52).keys()].some((i) => !allowed.has(i + 1));
    })!;
    const allowed = new Set([...t.fixedCetasikas, ...t.optionalCetasikas]);
    const extra = [...Array(52).keys()].map((i) => i + 1).find((id) => !allowed.has(id) && evaluateChemicalSynthesis(t, new Set([...t.fixedCetasikas, id])).extraForbidden.length > 0)!;
    const { host } = alchemy(t.id, [...t.fixedCetasikas, extra]);
    const fb = q(host, ".mnem-feedback-err");
    expect(fb.textContent).toContain(EXTRA);
    expect(fb.textContent).not.toContain(MISSING);
  });

  it("both missing and forbidden are listed together", () => {
    const t = challengeCittas.find((c) => c.fixedCetasikas.length > 1)!;
    const allowed = new Set([...t.fixedCetasikas, ...t.optionalCetasikas]);
    const extra = [...Array(52).keys()].map((i) => i + 1).find((id) => !allowed.has(id) && evaluateChemicalSynthesis(t, new Set([id])).extraForbidden.length > 0)!;
    const { host } = alchemy(t.id, [...t.fixedCetasikas.slice(1), extra]);
    const txt = q(host, ".mnem-feedback-err").textContent!;
    expect(txt).toContain(MISSING);
    expect(txt).toContain(EXTRA);
  });

  it("an invalid mix with neither missing nor forbidden members (Thīna without Middha) shows no verification banner", () => {
    const t = challengeCittas.find((c) => c.optionalCetasikas.includes(25) && c.optionalCetasikas.includes(26))!;
    expect(t).toBeDefined();
    const ids = [...t.fixedCetasikas, 25];
    const ev = evaluateChemicalSynthesis(t, new Set(ids));
    expect(ev.isValidConfiguration).toBe(false);
    expect(ev.missingFixed.length + ev.extraForbidden.length).toBe(0);
    const { host, ui } = alchemy(t.id, ids);
    expect(host.querySelector(".mnem-feedback-ok")).toBeNull();
    expect(host.querySelector(".mnem-feedback-err")).toBeNull();
    expect((ui as any).progress.missedQueue).toContain(`chem:${t.id}`);
  });

  it("active-ingredient counter: level 1 reveals fixed/total, levels 2-3 only the active count", () => {
    const t = challengeCittas.find((c) => c.optionalCetasikas.length > 0)!;
    const lvl1 = alchemy(t.id, [1, 2, 3], 1).host;
    const txt1 = q(lvl1, ".mnem-alchemy-counter").textContent!.replace(/\s+/g, " ");
    expect(txt1).toContain("Cetasikas na mistura: 3");
    expect(txt1).toContain(String(t.fixedCetasikas.length));
    expect(txt1).toContain(String(t.totalSangahaCount));
    for (const lvl of [2, 3] as const) {
      const h = alchemy(t.id, [1, 2, 3], lvl).host;
      const txt = q(h, ".mnem-alchemy-counter").textContent!.replace(/\s+/g, " ").trim();
      expect(txt).toBe("Cetasikas na mistura: 3");
    }
  });
});

describe("Mnemonic Lab UI - periodic atlas filters", () => {
  it("unknown filter value shows every element (default branch)", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, "#mnem-tab-periodic");
    const all = qa(host, "[data-atom-num]").length;
    (ui as any).perFilter = "mystery";
    (ui as any).render();
    expect(qa(host, "[data-atom-num]").length).toBe(all);
    expect(all).toBe(82);
  });
});
