import { describe, it, expect, afterEach, vi } from "vitest";

const hydrate = vi.hoisted(() => ({ impl: null as null | (() => Promise<any>) }));

vi.mock("../../src/abhidhamma-srs/offline-store.js", async (importOriginal) => {
  const orig = await importOriginal<typeof import("../../src/abhidhamma-srs/offline-store.js")>();
  return {
    ...orig,
    hydrateOfflineVault: (...args: any[]) => (hydrate.impl ? hydrate.impl() : (orig.hydrateOfflineVault as any)(...args)),
  };
});

import { MnemonicLabUI } from "../../src/mnemonic-lab/ui.js";
import { MNEMONIC_STORAGE_KEY, createInitialProgress, loadMnemonicProgress } from "../../src/mnemonic-lab/engine.js";
import { mountLab, q, settle } from "./cov-mnui-helpers.js";

const flush = async (n = 20) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0));
};

afterEach(async () => {
  hydrate.impl = null;
  (MnemonicLabUI as any).activeVaultChannel?.close?.();
  await settle();
});

describe("Mnemonic Lab UI - vault hydration on init (I/O isolated)", () => {
  it("a vault snapshot without mnemonic data leaves progress and storage untouched", async () => {
    hydrate.impl = async () => ({ snapshot: { schemaVersion: 1, states: {}, mnemonicLab: undefined } });
    const { host, ui } = mountLab("pt");
    const before = host.querySelector(".mnem-pillar-tab");
    await flush();
    expect((ui as any).progress.totalAttempts).toBe(0);
    expect(localStorage.getItem(MNEMONIC_STORAGE_KEY)).toBeNull();
    expect(host.querySelector(".mnem-pillar-tab")).toBe(before); // no re-render
  });

  it("a richer vault snapshot is merged, persisted and re-rendered", async () => {
    hydrate.impl = async () => ({
      snapshot: { schemaVersion: 1, states: {}, mnemonicLab: { ...createInitialProgress(), totalAttempts: 9, totalCorrect: 4, level: 3 } },
    });
    const { host, ui } = mountLab("pt");
    const before = host.querySelector(".mnem-pillar-tab");
    await flush();
    expect((ui as any).progress.totalAttempts).toBe(9);
    expect((ui as any).progress.level).toBe(3);
    expect(loadMnemonicProgress().totalAttempts).toBe(9);
    expect(host.querySelector(".mnem-pillar-tab")).not.toBe(before);
    expect(q<HTMLSelectElement>(host, "#mnem-rigor-select").value).toBe("3");
  });

  it("a vault snapshot identical to the current progress does not trigger a re-render", async () => {
    hydrate.impl = async () => ({ snapshot: { schemaVersion: 1, states: {}, mnemonicLab: createInitialProgress() } });
    const { host, ui } = mountLab("pt");
    const before = host.querySelector(".mnem-pillar-tab");
    await flush();
    expect((ui as any).progress.totalAttempts).toBe(0);
    expect(host.querySelector(".mnem-pillar-tab")).toBe(before);
  });

  it("hydration failure is swallowed and the lab stays usable", async () => {
    hydrate.impl = async () => {
      throw new Error("idb blocked");
    };
    const { host } = mountLab("pt");
    await flush();
    expect(host.querySelectorAll(".mnem-pillar-tab").length).toBe(2);
  });
});
