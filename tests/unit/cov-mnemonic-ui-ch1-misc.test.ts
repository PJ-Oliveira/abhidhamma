import { describe, it, expect, afterEach } from "vitest";
import { MnemonicLabUI } from "../../src/mnemonic-lab/ui.js";
import { CANONICAL_CITTAS_121 } from "../../src/mnemonic-lab/data.js";
import { defaultSwitchStateForFamily } from "../../src/mnemonic-lab/engine.js";
import { mountLab, qa, q, click, settle, type Lang } from "./cov-mnui-helpers.js";

afterEach(async () => {
  (MnemonicLabUI as any).activeVaultChannel?.close?.();
  await settle();
});

describe("Mnemonic Lab UI - Chapter 1 unresolvable switch combinations", () => {
  const impossible = () => ({ ...defaultSwitchStateForFamily("lobha"), bitCognitive: "vicikiccha" as const });

  it("challenge verify with a combination that matches no citta reports a wrong answer and shows an em-dash as current", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-bin-mode="challenge"]');
    const target = (ui as any).binTargetCitta;
    (ui as any).autoAlignFamily = false;
    (ui as any).switches = impossible();
    (ui as any).render();
    click(host, "#mnem-bin-verify");
    const fb = q(host, ".mnem-feedback-err");
    expect(fb.textContent).toContain("❌");
    const strongs = qa(fb, "strong").map((e) => e.textContent!.trim());
    expect(strongs).toContain("—");
    expect(strongs.some((t) => t.startsWith(`#${target.id} `))).toBe(true);
    expect((ui as any).binFeedback).toMatchObject({ isCorrect: false, synthesized: null });
    expect((ui as any).progress.missedQueue).toContain(`citta:${target.id}`);
  });

  it("explore mode renders no synthesized-citta card when the switches resolve to nothing", () => {
    const { host, ui } = mountLab("pt", 1);
    expect(host.querySelector(".mnem-synth-code")).not.toBeNull();
    (ui as any).switches = impossible();
    (ui as any).render();
    expect(host.querySelector(".mnem-synth-code")).toBeNull();
    expect(host.querySelector(".mnem-synth-pali")).toBeNull();
    // the matrix catalogue is still rendered
    expect(qa(host, "[data-load-citta]").length).toBeGreaterThan(0);
  });

  it("reverse chips omit the cognitive chip for an unrecognised cognitive bit", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-nary-drill="reverse"]');
    (ui as any).binTargetCitta = { ...CANONICAL_CITTAS_121[0]!, bitCognitive: "xyz" };
    (ui as any).render();
    const chipsTxt = qa(host, ".mnem-reverse-vector-card .mnem-rel-chip").map((c) => c.textContent!);
    expect(chipsTxt.some((t) => t.includes("🧠"))).toBe(false);
    expect(chipsTxt.some((t) => t.includes("🌊"))).toBe(true);
  });
});

describe("Mnemonic Lab UI - Chapter 1 family mismatch banner", () => {
  it("PT: names the target family with its formula label and the align button with its short label", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-bin-mode="challenge"]');
    (ui as any).autoAlignFamily = false;
    (ui as any).binTargetCitta = CANONICAL_CITTAS_121.find((c) => c.family === "dosa")!;
    (ui as any).switches = defaultSwitchStateForFamily("lobha");
    (ui as any).render();
    expect(q(host, ".mnem-mismatch-text strong").textContent).toBe("Dosa-mūla (2 = 1×1×2)");
    expect(q(host, "#mnem-bin-align-family").textContent!.replace(/\s+/g, " ").trim()).toContain("(Dosa-mūla)");
    click(host, "#mnem-bin-align-family");
    expect((ui as any).switches.family).toBe("dosa");
    expect(host.querySelector(".mnem-family-mismatch-banner")).toBeNull();
  });

  it("unsupported language: label falls back to the raw family id", () => {
    const { host, ui } = mountLab("fr", 1);
    click(host, '[data-bin-mode="challenge"]');
    (ui as any).autoAlignFamily = false;
    (ui as any).binTargetCitta = CANONICAL_CITTAS_121.find((c) => c.family === "dosa")!;
    (ui as any).switches = defaultSwitchStateForFamily("lobha");
    (ui as any).render();
    expect(q(host, ".mnem-mismatch-text strong").textContent).toBe("dosa");
    expect(q(host, "#mnem-bin-align-family").textContent).toContain("(dosa)");
  });

  it("banner is hidden at level 2 until the challenge is verified", () => {
    const { host, ui } = mountLab("pt", 2);
    click(host, '[data-bin-mode="challenge"]');
    (ui as any).autoAlignFamily = false;
    (ui as any).binTargetCitta = CANONICAL_CITTAS_121.find((c) => c.family === "dosa")!;
    (ui as any).switches = defaultSwitchStateForFamily("lobha");
    (ui as any).render();
    expect(host.querySelector(".mnem-family-mismatch-banner")).toBeNull();
    click(host, "#mnem-bin-verify");
    expect(q(host, ".mnem-family-mismatch-banner")).toBeTruthy();
  });
});

describe("Mnemonic Lab UI - Chapter 1 switch rows", () => {
  it("kiriya jati button becomes the pressed one for the Kāmasobhana family", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-bin-family="kamasobhana"]');
    click(host, '[data-bin-jati="kiriya"]');
    expect((ui as any).switches.jati).toBe("kiriya");
    const k = q(host, '[data-bin-jati="kiriya"]');
    expect(k.classList.contains("active")).toBe(true);
    expect(k.getAttribute("aria-pressed")).toBe("true");
    expect(q(host, '[data-bin-jati="kusala"]').getAttribute("aria-pressed")).toBe("false");
    expect(q(host, '[data-bin-jati="vipaka"]').getAttribute("aria-pressed")).toBe("false");
  });

  const kayaLabel: Record<Lang, [string, string]> = {
    pt: ["5. Kāya (Corpo · Dukkha)", "5. Kāya (Corpo · Sukha)"],
    en: ["5. Kāya (Body · Dukkha)", "5. Kāya (Body · Sukha)"],
    es: ["5. Kāya (Cuerpo · Dukkha)", "5. Kāya (Cuerpo · Sukha)"],
  };
  const doors: Record<Lang, string[]> = {
    pt: ["1. Cakkhu (Olho · Upe)", "2. Sota (Ouvido · Upe)", "3. Ghāna (Nariz · Upe)", "4. Jivhā (Língua · Upe)"],
    en: ["1. Cakkhu (Eye · Upe)", "2. Sota (Ear · Upe)", "3. Ghāna (Nose · Upe)", "4. Jivhā (Tongue · Upe)"],
    es: ["1. Cakkhu (Ojo · Upe)", "2. Sota (Oído · Upe)", "3. Ghāna (Nariz · Upe)", "4. Jivhā (Lengua · Upe)"],
  };
  for (const lang of ["pt", "en", "es"] as const) {
    it(`ahetuka slot labels per subgroup (${lang})`, () => {
      const { host } = mountLab(lang, 1);
      click(host, '[data-bin-family="ahetuka"]');
      const labels = () => qa(host, "[data-ahetuka-slot]").map((b) => b.textContent!.trim());
      click(host, '[data-ahetuka-sub="akusala_vipaka"]');
      expect(labels()).toEqual([...doors[lang], kayaLabel[lang][0], "6. Sampaṭicchana (Upe)", "7. Santīraṇa (Upe)"]);
      click(host, '[data-ahetuka-sub="kusala_vipaka"]');
      expect(labels()).toEqual([...doors[lang], kayaLabel[lang][1], "6. Sampaṭicchana (Upe)", "7. Santīraṇa (Som)", "8. Santīraṇa (Upe)"]);
      click(host, '[data-ahetuka-sub="kiriya"]');
      expect(labels()).toEqual(["1. Pañcadvārāvajjana (Upe)", "2. Manodvārāvajjana (Upe)", "3. Hasituppāda (Som)"]);
    });
  }
});
