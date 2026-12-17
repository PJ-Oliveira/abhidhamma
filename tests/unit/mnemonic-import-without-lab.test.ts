import { describe, it, expect, afterEach } from "vitest";
import { MnemonicLabUI } from "../../src/mnemonic-lab/ui.js";
import { createInitialAnkiCardState, createInitialAnkiStats, DEFAULT_ANKI_CONFIG } from "../../src/abhidhamma-srs/scheduler.js";
import { serializeProgressBackup } from "../../src/abhidhamma-srs/offline-store.js";

afterEach(() => {
  document.body.innerHTML = "";
  localStorage.clear();
});

describe("Mnemonic Lab import: a backup without Mnemonic Lab progress", () => {
  it("restores the SRS states", async () => {
    const prevAlert = globalThis.alert;
    globalThis.alert = () => {};
    try {
      const host = document.createElement("div");
      document.body.appendChild(host);
      const ui = new MnemonicLabUI(host, "pt");
      ui.init();

      const backup = {
        schemaVersion: 1,
        updatedAt: 1_700_000_000_600,
        states: { "c0.citta_atom": { ...createInitialAnkiCardState("c0.citta_atom"), reps: 1, lastReviewAt: 1_700_000_000_600 } },
        stats: { ...createInitialAnkiStats("2026-11-25"), totalReviewed: 1, reviewedToday: 1 },
        config: DEFAULT_ANKI_CONFIG,
        mnemonics: {},
        reviewLogCount: 0,
        recentLog: [],
      };
      const fileInput = host.querySelector<HTMLInputElement>("#mnem-vault-file-input")!;
      const file = { text: async () => serializeProgressBackup(backup as any) } as unknown as File;
      Object.defineProperty(fileInput, "files", { value: [file], configurable: true });
      fileInput.dispatchEvent(new Event("change"));
      await new Promise((r) => setTimeout(r, 50));

      expect(localStorage.getItem("atp.abhidhamma.anki.cards.v1")).toContain("c0.citta_atom");
    } finally {
      globalThis.alert = prevAlert;
    }
  });
});
