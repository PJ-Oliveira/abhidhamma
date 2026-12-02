import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { MnemonicLabUI } from "../../src/mnemonic-lab/ui.js";
import { CANONICAL_CITTAS_121, CANONICAL_CITTAS_89 } from "../../src/mnemonic-lab/data.js";
import { MNEMONIC_STORAGE_KEY, loadMnemonicProgress } from "../../src/mnemonic-lab/engine.js";
import { serializeProgressBackup, VAULT_BROADCAST_CHANNEL } from "../../src/abhidhamma-srs/offline-store.js";
import { mountLab, click, q, qa, setLevel, chapter, settle } from "./cov-mnui-helpers.js";

const flush = async (n = 8) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0));
};

afterEach(async () => {
  (MnemonicLabUI as any).activeVaultChannel?.close?.();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  await settle();
});

describe("Mnemonic Lab UI - bootstrap, language fallback and vault channel", () => {
  it("falls back to Portuguese strings and loc() for an unsupported language code", () => {
    const { host, ui } = mountLab("fr");
    const pt = mountLab("pt").host;
    expect(host.querySelector(".mnem-pillar-tab")?.textContent?.trim()).toBe("⚡ 1. Descompactador N-ário (Nava Paricchedā · 89/121)");
    expect(host.querySelector(".mnem-pillar-tab")?.textContent?.trim()).toBe(pt.querySelector(".mnem-pillar-tab")?.textContent?.trim());
    expect((ui as any).loc("a", "b", "c")).toBe("a");
  });

  it("alerts with the Portuguese message when the language is unsupported (same as PT)", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    const bad = async (lang: string) => {
      const { host } = mountLab(lang);
      const input = q<HTMLInputElement>(host, "#mnem-vault-file-input");
      Object.defineProperty(input, "files", { value: [{ text: async () => "NOT-JSON" }], configurable: true });
      input.dispatchEvent(new Event("change"));
      await flush(30);
      return alertSpy.mock.calls.at(-1)![0] as string;
    };
    const frMsg = await bad("fr");
    const ptMsg = await bad("pt");
    const enMsg = await bad("en");
    expect(alertSpy).toHaveBeenCalledTimes(3);
    expect(frMsg).toBe(ptMsg);
    expect(enMsg).not.toBe(ptMsg);
    expect(ptMsg.length).toBeGreaterThan(5);
  });

  it("initialises without BroadcastChannel (no vault channel is created) and still renders", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    (MnemonicLabUI as any).activeVaultChannel = null;
    const { host, ui } = mountLab("pt");
    expect((ui as any).vaultChannel).toBeNull();
    expect((MnemonicLabUI as any).activeVaultChannel).toBeNull();
    expect(host.querySelectorAll(".mnem-pillar-tab").length).toBe(2);
  });

  it("re-renders and merges progress when another tab broadcasts a vault message", async () => {
    const { host, ui } = mountLab("pt");
    expect((ui as any).vaultChannel).not.toBeNull();
    const before = host.querySelector(".mnem-pillar-tab");
    localStorage.setItem(
      MNEMONIC_STORAGE_KEY,
      JSON.stringify({ ...loadMnemonicProgress(), totalAttempts: 17 })
    );
    const sender = new BroadcastChannel(VAULT_BROADCAST_CHANNEL);
    sender.postMessage("sync");
    await flush(30);
    sender.close();
    expect((ui as any).progress.totalAttempts).toBe(17);
    expect(host.querySelector(".mnem-pillar-tab")).not.toBe(before); // DOM was rebuilt
  });

  it("hydrate with an empty vault does not touch stored progress", async () => {
    localStorage.clear();
    const { ui } = mountLab("pt");
    await flush(40);
    expect((ui as any).progress.totalAttempts).toBe(0);
    expect(localStorage.getItem(MNEMONIC_STORAGE_KEY)).toBeNull();
  });

  it("hydrate merges richer vault progress, persists it and re-renders", async () => {
    localStorage.setItem(
      MNEMONIC_STORAGE_KEY,
      JSON.stringify({ ...loadMnemonicProgress(), totalAttempts: 5, level: 2 })
    );
    const { host, ui } = mountLab("pt");
    await flush(40);
    expect((ui as any).progress.totalAttempts).toBeGreaterThanOrEqual(5);
    expect(q<HTMLSelectElement>(host, "#mnem-rigor-select").value).toBe("2");
  });
});

describe("Mnemonic Lab UI - rigor level controls", () => {
  it("ignores unknown rigor values and tampered or already-active level seals", () => {
    const { host } = mountLab("pt", 2);
    const sel = q<HTMLSelectElement>(host, "#mnem-rigor-select");
    const opt = document.createElement("option");
    opt.value = "7";
    sel.appendChild(opt);
    sel.value = "7";
    sel.dispatchEvent(new Event("change"));
    expect(loadMnemonicProgress().level).toBe(2);
    expect(q<HTMLSelectElement>(host, "#mnem-rigor-select")).toBe(sel); // no re-render happened

    const seal3 = q<HTMLButtonElement>(host, '[data-set-level="3"]');
    seal3.dataset.setLevel = "9";
    seal3.click();
    expect(loadMnemonicProgress().level).toBe(2);
    const seal2 = q<HTMLButtonElement>(host, '[data-set-level="2"]');
    seal2.click(); // already active
    expect(q<HTMLButtonElement>(host, '[data-set-level="2"]')).toBe(seal2); // no re-render
    expect(seal2.getAttribute("aria-pressed")).toBe("true");
  });

  it("select change updates level, persists it and re-renders with the new pressed seal", () => {
    const { host } = mountLab("pt", 1);
    const sel = q<HTMLSelectElement>(host, "#mnem-rigor-select");
    sel.value = "3";
    sel.dispatchEvent(new Event("change"));
    expect(loadMnemonicProgress().level).toBe(3);
    expect(q<HTMLButtonElement>(host, '[data-set-level="3"]').getAttribute("aria-pressed")).toBe("true");
    expect(q<HTMLButtonElement>(host, '[data-set-level="1"]').getAttribute("aria-pressed")).toBe("false");
  });
});

describe("Mnemonic Lab UI - vault import guards", () => {
  it("does nothing when the file input fires change without a file", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    const { host } = mountLab("pt");
    const input = q<HTMLInputElement>(host, "#mnem-vault-file-input");
    Object.defineProperty(input, "files", { value: [], configurable: true });
    input.dispatchEvent(new Event("change"));
    await flush(20);
    expect(alertSpy).not.toHaveBeenCalled();
    expect(q<HTMLInputElement>(host, "#mnem-vault-file-input")).toBe(input); // not re-rendered
  });

  it("imports a backup that carries no mnemonic-lab block: progress is untouched and success alert is shown", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    const { host, ui } = mountLab("en");
    const before = JSON.stringify((ui as any).progress);
    const backup = serializeProgressBackup({
      schemaVersion: 1,
      updatedAt: Date.now(),
      states: {},
      stats: { totalReviewed: 0, totalCorrect: 0 } as any,
      config: {} as any,
      mnemonics: {},
      recentLog: [],
    } as any);
    const input = q<HTMLInputElement>(host, "#mnem-vault-file-input");
    Object.defineProperty(input, "files", { value: [{ text: async () => backup }], configurable: true });
    input.dispatchEvent(new Event("change"));
    await flush(40);
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(String(alertSpy.mock.calls[0]![0])).toMatch(/import|Import|backup|restored/i);
    expect(JSON.stringify((ui as any).progress)).toBe(before);
  });

  it("clicking the import button opens the hidden file input", () => {
    const { host } = mountLab("pt");
    const input = q<HTMLInputElement>(host, "#mnem-vault-file-input");
    const clickSpy = vi.spyOn(input, "click");
    click(host, "#mnem-vault-import");
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it("export builds a dated JSON file name and revokes the object URL after a second", () => {
    vi.useFakeTimers();
    try {
      const { host } = mountLab("pt");
      const createUrl = vi.fn(() => "blob:fake");
      const revokeUrl = vi.fn();
      (URL as any).createObjectURL = createUrl;
      (URL as any).revokeObjectURL = revokeUrl;
      let downloaded = "";
      const origClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
        downloaded = this.download;
      };
      click(host, "#mnem-vault-export");
      HTMLAnchorElement.prototype.click = origClick;
      expect(downloaded).toMatch(/^abhidhamma-vault-backup-\d{4}-\d{2}-\d{2}\.json$/);
      expect(createUrl).toHaveBeenCalledTimes(1);
      expect(revokeUrl).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1000);
      expect(revokeUrl).toHaveBeenCalledWith("blob:fake");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("Mnemonic Lab UI - pillar tabs keyboard and click semantics", () => {
  it("clicking the already active pillar tab does not rebuild the DOM", () => {
    const { host } = mountLab("pt");
    const tab = q<HTMLButtonElement>(host, '.mnem-pillar-tab[data-pillar="binary"]');
    tab.click();
    expect(q(host, '.mnem-pillar-tab[data-pillar="binary"]')).toBe(tab);
  });

  it("ArrowRight/ArrowLeft cycle (with wrap) and focus the new tab; other keys are ignored", () => {
    const { host } = mountLab("pt");
    const order = qa<HTMLButtonElement>(host, ".mnem-pillar-tab").map((t) => t.dataset.pillar);
    expect(order.length).toBe(2);
    const key = (k: string) => {
      const active = q<HTMLButtonElement>(host, '.mnem-pillar-tab[aria-selected="true"]');
      const ev = new KeyboardEvent("keydown", { key: k, cancelable: true, bubbles: true });
      active.dispatchEvent(ev);
      return ev;
    };
    const ignored = key("ArrowDown");
    expect(ignored.defaultPrevented).toBe(false);
    const activeId = () => q(host, '.mnem-pillar-tab[aria-selected="true"]').getAttribute("data-pillar");
    expect(activeId()).toBe(order[0]);
    const left = key("ArrowLeft"); // wraps to last
    expect(left.defaultPrevented).toBe(true);
    expect(activeId()).toBe(order[1]);
    expect(document.activeElement).toBe(q(host, `.mnem-pillar-tab[data-pillar="${order[1]}"]`));
    key("ArrowRight"); // wraps to first
    expect(activeId()).toBe(order[0]);
    key("ArrowRight");
    expect(activeId()).toBe(order[1]);
  });
});

describe("Mnemonic Lab UI - Chapter 1 control guards and auto-align semantics", () => {
  it("tampered empty data attributes are ignored by mode / scope / family / jati / ahetuka-sub handlers", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-bin-mode="challenge"]');
    click(host, '[data-bin-family="kamasobhana"]');
    const snap = () => JSON.stringify([(ui as any).binMode, (ui as any).binFamilyScope, (ui as any).switches]);
    const before = snap();
    for (const sel of ["[data-bin-mode]", "[data-bin-scope]", "[data-bin-family]", "[data-bin-jati]"]) {
      const el = q<HTMLElement>(host, sel);
      const attr = sel.slice(1, -1);
      el.setAttribute(attr, "");
      el.click();
    }
    expect(snap()).toBe(before);
  });

  it("ahetuka-sub with empty id is ignored while a real id resets the slot", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-bin-family="ahetuka"]');
    const subs = qa<HTMLButtonElement>(host, "[data-ahetuka-sub]");
    expect(subs.length).toBeGreaterThan(1);
    click(host, '[data-ahetuka-slot="1"]');
    expect((ui as any).switches.ahetukaSlot).toBe(1);
    const first = qa<HTMLButtonElement>(host, "[data-ahetuka-sub]")[0]!;
    first.setAttribute("data-ahetuka-sub", "");
    first.click();
    expect((ui as any).switches.ahetukaSlot).toBe(1);
    const second = qa<HTMLButtonElement>(host, "[data-ahetuka-sub]")[1]!;
    second.click();
    expect((ui as any).switches.ahetukaSlot).toBe(0);
    expect((ui as any).switches.ahetukaSubgroup).toBe(second.dataset.ahetukaSub);
  });

  it("scope selection with auto-align OFF keeps switches; with ON realigns to the new target family", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-bin-mode="challenge"]');
    const cb = q<HTMLInputElement>(host, "#mnem-bin-autoalign-toggle");
    cb.checked = false;
    cb.dispatchEvent(new Event("change"));
    click(host, '[data-bin-family="lokuttara"]');
    expect((ui as any).switches.family).toBe("lokuttara");
    click(host, '[data-bin-scope="dosa"]');
    expect((ui as any).binTargetCitta.family).toBe("dosa");
    expect((ui as any).switches.family).toBe("lokuttara"); // untouched: auto-align is off
    const cb2 = q<HTMLInputElement>(host, "#mnem-bin-autoalign-toggle");
    expect(cb2.checked).toBe(false);
    cb2.checked = true;
    cb2.dispatchEvent(new Event("change"));
    expect((ui as any).switches.family).toBe("dosa"); // re-aligned on toggle-on
    click(host, '[data-bin-scope="moha"]');
    expect((ui as any).switches.family).toBe("moha"); // auto-align ON follows scope
  });

  it("turning auto-align ON when switches already match the target keeps the switch object", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-bin-mode="challenge"]');
    const cb = q<HTMLInputElement>(host, "#mnem-bin-autoalign-toggle");
    cb.checked = false;
    cb.dispatchEvent(new Event("change"));
    const targetFam = (ui as any).binTargetCitta.family;
    click(host, `[data-bin-family="${targetFam}"]`);
    (ui as any).switches = { ...(ui as any).switches, bitVedana: 0 };
    const sw = (ui as any).switches;
    const cb2 = q<HTMLInputElement>(host, "#mnem-bin-autoalign-toggle");
    cb2.checked = true;
    cb2.dispatchEvent(new Event("change"));
    expect((ui as any).switches).toBe(sw);
  });

  it("toggling 121 -> 89 with auto-align off and a lokuttara 5th jhāna resets jhāna to 1; other families keep switches", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-bin-mode="challenge"]');
    const cb = q<HTMLInputElement>(host, "#mnem-bin-autoalign-toggle");
    cb.checked = false;
    cb.dispatchEvent(new Event("change"));
    click(host, '[data-bin-family="lokuttara"]');
    click(host, '[data-bin-jhana="5"]');
    expect((ui as any).switches.jhanaStage).toBe(5);
    click(host, "#mnem-bin-mode-toggle");
    expect((ui as any).binEnumMode).toBe(89);
    expect((ui as any).switches.family).toBe("lokuttara");
    expect((ui as any).switches.jhanaStage).toBe(1);
    // back to 121 then a non-lokuttara family: switches survive the toggle
    click(host, "#mnem-bin-mode-toggle");
    click(host, '[data-bin-family="lobha"]');
    const before = (ui as any).switches;
    click(host, "#mnem-bin-mode-toggle");
    expect((ui as any).binEnumMode).toBe(89);
    expect((ui as any).switches).toBe(before);
  });

  it("with auto-align ON the toggle realigns switches to the new target family", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, "#mnem-bin-mode-toggle");
    expect((ui as any).switches.family).toBe((ui as any).binTargetCitta.family);
  });

  it("explore-mode matrix: loading ahetuka / kamasobhana / lokuttara cittas maps ids to subgroup + slot exactly", () => {
    const { host, ui } = mountLab("pt", 1);
    const load = (id: number, fam: string) => {
      click(host, `[data-bin-family="${fam}"]`);
      q<HTMLButtonElement>(host, `[data-load-citta="${id}"]`).click();
      return (ui as any).switches;
    };
    // Akusala-vipāka ahetuka ids 13..19: slot = id-13, subgroup akusala_vipaka
    let sw = load(15, "ahetuka");
    expect(sw.ahetukaSubgroup).toBe("akusala_vipaka");
    expect(sw.ahetukaSlot).toBe(2);
    expect(sw.family).toBe("ahetuka");
    // id < 13 (lobha/dosa/moha families) clamps slot at 0
    sw = load(3, "lobha");
    expect(sw.ahetukaSubgroup).toBe("akusala_vipaka");
    expect(sw.ahetukaSlot).toBe(0);
    // Kusala-vipāka ahetuka ids 20..27 -> slot = id-20
    sw = load(22, "ahetuka");
    expect(sw.ahetukaSubgroup).toBe("kusala_vipaka");
    expect(sw.ahetukaSlot).toBe(2);
    // Kiriya ahetuka from 28 -> slot = id-28
    sw = load(29, "ahetuka");
    expect(sw.ahetukaSubgroup).toBe("kiriya");
    expect(sw.ahetukaSlot).toBe(1);
    // A non-jhāna citta (lobha) falls back to jhāna 1 / magga 1; a lokuttara citta keeps its own stage
    const lok = CANONICAL_CITTAS_121.find((c) => c.family === "lokuttara" && c.maggaStage === 3 && c.jhanaStage === 2)!;
    sw = load(lok.id, "lokuttara");
    expect(sw.maggaStage).toBe(3);
    expect(sw.jhanaStage).toBe(2);
    const lobha = CANONICAL_CITTAS_121.find((c) => c.family === "lobha")!;
    sw = load(lobha.id, "lobha");
    expect(sw.jhanaStage).toBe(1);
    expect(sw.maggaStage).toBe(1);
    expect(sw.arupaBase).toBe(1);
  });

  it("in 89 mode loading cittas uses the 89 pool; an id that is not in the pool is ignored", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, "#mnem-bin-mode-toggle");
    expect((ui as any).binEnumMode).toBe(89);
    click(host, '[data-bin-family="lokuttara"]');
    const cells = qa<HTMLButtonElement>(host, "[data-load-citta]");
    expect(cells.length).toBe(CANONICAL_CITTAS_89.filter((c) => c.family === "lokuttara").length);
    const cell = cells[0]!;
    cell.click();
    const sw1 = (ui as any).switches;
    expect(sw1.family).toBe("lokuttara");
    const cell2 = qa<HTMLButtonElement>(host, "[data-load-citta]")[0]!;
    cell2.setAttribute("data-load-citta", "99999");
    cell2.click();
    expect((ui as any).switches).toBe(sw1);
  });
});

describe("Mnemonic Lab UI - chapter / drill / reverse / synthesis guards", () => {
  it("ignores empty drill ids, same drill, and out-of-range or same chapter clicks", () => {
    const { host, ui } = mountLab("pt", 1);
    const drill = q<HTMLButtonElement>(host, '[data-nary-drill="reverse"]');
    drill.setAttribute("data-nary-drill", "");
    drill.click();
    expect((ui as any).naryDrillMode).toBe("encode");
    const same = q<HTMLButtonElement>(host, '[data-nary-drill="encode"]');
    same.click();
    expect(q(host, '[data-nary-drill="encode"]')).toBe(same); // no re-render
    const ch = q<HTMLButtonElement>(host, '[data-bin-chapter="3"]');
    ch.setAttribute("data-bin-chapter", "12");
    ch.click();
    expect((ui as any).binActiveChapter).toBe(1);
    const cur = q<HTMLButtonElement>(host, '[data-bin-chapter="1"]');
    cur.click(); // same chapter, not in synthesis mode
    expect(q(host, '[data-bin-chapter="1"]')).toBe(cur);
    expect((ui as any).binActiveChapter).toBe(1);
  });

  it("reverse choice: second click after feedback is ignored, id-less buttons are ignored, results are recorded once", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-nary-drill="reverse"]');
    const target = String((ui as any).binTargetCitta.id);
    const blank = qa<HTMLButtonElement>(host, "[data-reverse-choice]").find((b) => b.dataset.reverseChoice !== target)!;
    blank.setAttribute("data-reverse-choice", "");
    blank.click();
    expect((ui as any).reverseFeedback).toBeNull();
    blank.setAttribute("data-reverse-choice", "restored");
    const attemptsBefore = (ui as any).progress.totalAttempts;
    q<HTMLButtonElement>(host, `[data-reverse-choice="${target}"]`).click();
    expect((ui as any).reverseFeedback).toMatchObject({ isCorrect: true, targetId: target });
    expect((ui as any).progress.totalAttempts).toBe(attemptsBefore + 1);
    // a stale handler (button no longer disabled) must not record a second attempt
    const other = qa<HTMLButtonElement>(host, "[data-reverse-choice]").find((b) => b.dataset.reverseChoice !== target)!;
    other.disabled = false;
    other.click();
    expect((ui as any).progress.totalAttempts).toBe(attemptsBefore + 1);
    expect((ui as any).reverseFeedback.isCorrect).toBe(true);
  });

  it("synthesis: axis guard, choice guards and correct/incorrect recording", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-nary-drill="synthesis"]');
    const allAxis = q<HTMLButtonElement>(host, '[data-syn-axis="all"]');
    allAxis.click(); // same axis: no re-render
    expect(q(host, '[data-syn-axis="all"]')).toBe(allAxis);
    const blankAxis = qa<HTMLButtonElement>(host, "[data-syn-axis]")[1]!;
    const realAxis = blankAxis.dataset.synAxis;
    blankAxis.setAttribute("data-syn-axis", "");
    blankAxis.click();
    expect((ui as any).synthesisAxis).toBe("all");
    blankAxis.setAttribute("data-syn-axis", realAxis!);
    blankAxis.click();
    expect((ui as any).synthesisAxis).toBe(realAxis);

    const target = (ui as any).synthesisTarget.id as string;
    const blankChoice = qa<HTMLButtonElement>(host, "[data-syn-choice]").find((b) => b.dataset.synChoice !== target)!;
    const realChoice = blankChoice.dataset.synChoice!;
    blankChoice.setAttribute("data-syn-choice", "");
    blankChoice.click();
    expect((ui as any).synthesisFeedback).toBeNull();
    blankChoice.setAttribute("data-syn-choice", realChoice);
    const wrong = qa<HTMLButtonElement>(host, "[data-syn-choice]").find((b) => b.dataset.synChoice && b.dataset.synChoice !== target)!;
    wrong.click();
    expect((ui as any).synthesisFeedback).toMatchObject({ isCorrect: false, selectedId: wrong.dataset.synChoice });
    const attempts = (ui as any).progress.totalAttempts;
    const stale = qa<HTMLButtonElement>(host, "[data-syn-choice]").find((b) => b.dataset.synChoice === target)!;
    stale.disabled = false;
    stale.click();
    expect((ui as any).progress.totalAttempts).toBe(attempts);
    expect((ui as any).synthesisFeedback.isCorrect).toBe(false);
  });

  it("synthesis next cycles to a different item and clears feedback", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, '[data-nary-drill="synthesis"]');
    const first = (ui as any).synthesisTarget.id;
    const t = qa<HTMLButtonElement>(host, "[data-syn-choice]").find((b) => b.dataset.synChoice === first)!;
    t.click();
    click(host, "#mnem-syn-next");
    expect((ui as any).synthesisTarget.id).not.toBe(first);
    expect((ui as any).synthesisFeedback).toBeNull();
  });
});

describe("Mnemonic Lab UI - N-ary encode guards (chapters 2-9)", () => {
  it("submatrix: empty / already-selected ids ignored; switch buttons with missing value ignored; verify without a target is a no-op", () => {
    const { host, ui } = mountLab("pt", 1);
    chapter(host, 2);
    const sm = qa<HTMLButtonElement>(host, "[data-nary-submatrix]");
    expect(sm.length).toBeGreaterThan(1);
    const allBtn = q<HTMLButtonElement>(host, '[data-nary-submatrix="all"]');
    allBtn.click(); // same scope
    expect(q(host, '[data-nary-submatrix="all"]')).toBe(allBtn);
    const blank = sm[1]!;
    blank.setAttribute("data-nary-submatrix", "");
    blank.click();
    expect((ui as any).narySubmatrixScope).toBe("all");

    const keyBtn = q<HTMLButtonElement>(host, "[data-nary-key]");
    const before = JSON.stringify((ui as any).narySwitches);
    keyBtn.setAttribute("data-nary-key", "");
    keyBtn.click();
    const keyBtn2 = qa<HTMLButtonElement>(host, "[data-nary-key]")[1]!;
    keyBtn2.removeAttribute("data-nary-val");
    keyBtn2.click();
    expect(JSON.stringify((ui as any).narySwitches)).toBe(before);

    (ui as any).binTargetNaryItem = undefined;
    const attempts = (ui as any).progress.totalAttempts;
    click(host, "#mnem-nary-verify");
    expect((ui as any).progress.totalAttempts).toBe(attempts);
    expect((ui as any).naryFeedback).toBeNull();
  });

  it("numeric switch values are coerced to numbers (negative and positive), strings kept", () => {
    const { host, ui } = mountLab("pt", 1);
    chapter(host, 2);
    const b = q<HTMLButtonElement>(host, "[data-nary-key]");
    b.setAttribute("data-nary-key", "slot");
    b.setAttribute("data-nary-val", "-3");
    b.click();
    expect((ui as any).narySwitches.slot).toBe(-3);
    const b2 = q<HTMLButtonElement>(host, "[data-nary-key]");
    b2.setAttribute("data-nary-key", "slot");
    b2.setAttribute("data-nary-val", "x7");
    b2.click();
    expect((ui as any).narySwitches.slot).toBe("x7");
  });

  it("load-item with an unknown id is ignored; a real item replaces the switches exactly", () => {
    const { host, ui } = mountLab("pt", 1);
    chapter(host, 2);
    const items = qa<HTMLButtonElement>(host, "[data-nary-load-item]");
    if (items.length === 0) {
      // list is only rendered once an item is on screen; use the target item itself
      expect((ui as any).binTargetNaryItem).toBeTruthy();
    }
    const btn = q<HTMLButtonElement>(host, "[data-nary-load-item]");
    const id = btn.dataset.naryLoadItem!;
    const state0 = JSON.stringify((ui as any).narySwitches);
    btn.setAttribute("data-nary-load-item", "does-not-exist");
    btn.click();
    expect(JSON.stringify((ui as any).narySwitches)).toBe(state0);
    const real = qa<HTMLButtonElement>(host, "[data-nary-load-item]").find((x) => x.dataset.naryLoadItem === id) ?? q<HTMLButtonElement>(host, "[data-nary-load-item]");
    real.click();
    expect(Object.keys((ui as any).narySwitches).length).toBeGreaterThan(2);
  });

  it("reverse and next in a chapter >1 use the chapter pool; reverse-next advances the target", () => {
    const { host, ui } = mountLab("pt", 1);
    chapter(host, 3);
    click(host, '[data-nary-drill="reverse"]');
    const first = (ui as any).binTargetNaryItem.id;
    q<HTMLButtonElement>(host, `[data-reverse-choice="${first}"]`).click();
    expect((ui as any).reverseFeedback.isCorrect).toBe(true);
    click(host, "#mnem-reverse-next");
    expect((ui as any).reverseFeedback).toBeNull();
    expect((ui as any).binTargetNaryItem.id).not.toBe(first);
    expect((ui as any).binTargetNaryItem.chapter).toBe(3);
  });
});

describe("Mnemonic Lab UI - Pillar 2 / 3 handler guards", () => {
  it("per-mode / per-filter / atom handlers ignore empty or unknown values", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, "#mnem-tab-periodic");
    const m = q<HTMLButtonElement>(host, "[data-per-mode]");
    m.setAttribute("data-per-mode", "");
    m.click();
    expect((ui as any).perMode).toBe("atlas");
    const f = qa<HTMLButtonElement>(host, "[data-per-filter]")[1]!;
    f.setAttribute("data-per-filter", "");
    f.click();
    expect((ui as any).perFilter).toBe("all");
    const atom = q<HTMLButtonElement>(host, "[data-atom-num]");
    const sel0 = (ui as any).selectedAtom;
    atom.setAttribute("data-atom-num", "9999");
    atom.click();
    expect((ui as any).selectedAtom).toBe(sel0);
  });

  it("nibbana filter keeps only the nibbāna element; other filter values are handled", () => {
    const { host } = mountLab("pt", 1);
    click(host, "#mnem-tab-periodic");
    click(host, '[data-per-filter="nibbana"]');
    const tiles = qa<HTMLButtonElement>(host, "[data-atom-num]");
    expect(tiles.length).toBe(1);
    expect(tiles[0]!.textContent).toMatch(/Nibb/i);
  });

  it("alchemy: toggling an active ingredient removes it; unknown macros are no-ops; macro toggles all members", () => {
    const { host, ui } = mountLab("pt", 1);
    click(host, "#mnem-tab-periodic");
    click(host, '[data-per-mode="alchemy"]');
    expect([...(ui as any).activeChemSet].sort((a: number, b: number) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    click(host, '[data-chem-toggle="3"]');
    expect((ui as any).activeChemSet.has(3)).toBe(false);
    click(host, '[data-chem-toggle="3"]');
    expect((ui as any).activeChemSet.has(3)).toBe(true);
    const unk = q<HTMLButtonElement>(host, "[data-chem-macro]");
    unk.setAttribute("data-chem-macro", "bogus");
    const before = [...(ui as any).activeChemSet];
    unk.click();
    expect([...(ui as any).activeChemSet]).toEqual(before);
    // univ7 is fully present -> macro removes all 7; second click adds them back
    click(host, '[data-chem-macro="univ7"]');
    expect((ui as any).activeChemSet.size).toBe(0);
    click(host, '[data-chem-macro="pak6"]');
    expect([...(ui as any).activeChemSet].sort((a: number, b: number) => a - b)).toEqual([8, 9, 10, 11, 12, 13]);
    click(host, '[data-chem-macro="pak6"]');
    expect((ui as any).activeChemSet.size).toBe(0);
  });
});
