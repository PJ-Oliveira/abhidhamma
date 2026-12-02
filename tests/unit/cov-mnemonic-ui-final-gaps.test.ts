import { describe, it, expect, afterEach, vi } from "vitest";
import { MnemonicLabUI } from "../../src/mnemonic-lab/ui.js";
import { getNaryItemsForChapter } from "../../src/mnemonic-lab/engine.js";
import { getSubmatricesForChapter } from "../../src/mnemonic-lab/nary-chapters-data.js";
import { serializeProgressBackup } from "../../src/abhidhamma-srs/offline-store.js";
import { mountLab, qa, q, click, chapter, settle } from "./cov-mnui-helpers.js";

const flush = async (n = 40) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0));
};

afterEach(async () => {
  (MnemonicLabUI as any).activeVaultChannel?.close?.();
  vi.restoreAllMocks();
  await settle();
});

describe("Mnemonic Lab UI - Chapter 2 akusala sub-group labels (clean vs verbose)", () => {
  const verbose = [
    ["moha", "Moha-catukka (4 Universais Akusala)", "Moha-catukka"],
    ["lobha", "Lobha-tríade (3 Raiz Apego)", "Lobha-tika"],
    ["dosa", "Dosa-catukka (4 Raiz Aversão)", "Dosa-catukka"],
    ["thina", "Thīna-duka (2 Torpor/Lentidão)", "Thīna-duka"],
    ["vicikiccha", "Vicikicchā (1 Dúvida Cética)", "Vicikicchā"],
  ] as const;

  for (const level of [1, 2, 3] as const) {
    it(`level ${level} renders ${level === 1 ? "verbose" : "clean"} labels`, () => {
      const { host, ui } = mountLab("pt", level);
      chapter(host, 2);
      (ui as any).narySwitches = { lens: "sampayoga", group: "akusala", sub: "moha", slot: 1, yogita: "niyata", sampayoga: 12 };
      (ui as any).render();
      const subs = qa<HTMLButtonElement>(host, '[data-nary-key="sub"]');
      expect(subs.map((b) => b.dataset.naryVal)).toEqual(verbose.map((v) => v[0]));
      expect(subs.map((b) => b.textContent!.trim())).toEqual(verbose.map((v) => (level === 1 ? v[1] : v[2])));
    });
  }
});

describe("Mnemonic Lab UI - submatrix equation chip resolves through primaryGroup when an item has no submatrix", () => {
  it("shows the equation of the sub-matrix whose id equals the item's primaryGroup", () => {
    let pick: { ch: number; item: any; sm: any } | null = null;
    for (let ch = 2; ch <= 9 && !pick; ch++) {
      for (const it of getNaryItemsForChapter(ch as any)) {
        const sm = getSubmatricesForChapter(ch as any).find((m) => m.id === it.primaryGroup);
        if (sm) {
          pick = { ch, item: it, sm };
          break;
        }
      }
    }
    expect(pick, "an item whose primaryGroup is also a sub-matrix id exists").not.toBeNull();
    const { host, ui } = mountLab("pt", 1);
    chapter(host, pick!.ch);
    (ui as any).binTargetNaryItem = { ...pick!.item, submatrix: undefined };
    (ui as any).render();
    const chips = qa(host, ".mnem-eq-chip").map((c) => c.textContent!.replace(/\s+/g, " "));
    expect(chips.some((t) => t.includes(`${pick!.sm.equation.pt} (${pick!.sm.asRef})`))).toBe(true);
  });
});

describe("Mnemonic Lab UI - misc handlers", () => {
  it("chem macro button stripped of its macro id is a no-op", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, "#mnem-tab-periodic");
    click(host, '[data-per-mode="alchemy"]');
    const before = [...(ui as any).activeChemSet];
    const btn = q<HTMLButtonElement>(host, "[data-chem-macro]");
    btn.removeAttribute("data-chem-macro");
    btn.click();
    expect([...(ui as any).activeChemSet]).toEqual(before);
  });

  it("import success alert falls back to Portuguese for an unsupported language, and equals the PT text", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    const backup = serializeProgressBackup({
      schemaVersion: 1,
      updatedAt: Date.now(),
      states: {},
      stats: { totalReviewed: 0, totalCorrect: 0 } as any,
      config: {} as any,
      mnemonics: {},
      recentLog: [],
    } as any);
    const run = async (lang: string) => {
      const { host } = mountLab(lang);
      const input = q<HTMLInputElement>(host, "#mnem-vault-file-input");
      Object.defineProperty(input, "files", { value: [{ text: async () => backup }], configurable: true });
      input.dispatchEvent(new Event("change"));
      await flush();
      return alertSpy.mock.calls.at(-1)![0] as string;
    };
    const fr = await run("fr");
    const pt = await run("pt");
    expect(pt).toBe("✅ Cópia restaurada e sincronizada nas 4 camadas com sucesso!");
    expect(fr).toBe(pt);
    expect(await run("en")).toBe("✅ Backup restored and synced across all 4 layers successfully!");
    expect(await run("es")).toBe("✅ ¡Copia restaurada y sincronizada en las 4 capas con éxito!");
  });
});
