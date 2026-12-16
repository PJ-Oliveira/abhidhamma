import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AvataraDatasetLoader } from "../../src/abhidhammavatara/loader.js";
import { AvataraProgressStore } from "../../src/abhidhammavatara/storage.js";
import { AbhidhammavataraUI } from "../../src/abhidhammavatara/ui.js";
import type { AvataraDataset } from "../../src/abhidhammavatara/types.js";

/**
 * Regression: the Games view kept the progress snapshot it was given when the tab was drawn. Attempts and finished
 * matches are saved without redrawing the tab, so going back to the lobby (or replaying) after a match showed stale
 * stats and an empty history until the page was reloaded. The view now reads the parent's latest progress.
 */

const DATASET = JSON.parse(readFileSync("data/srs/abhidhammavatara_dataset.json", "utf-8")) as AvataraDataset;

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear() { data.clear(); },
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, String(v)),
  };
}

const settle = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); };

describe("Games tab: the lobby reflects a match that just finished", () => {
  it("shows the finished match in the history and the mode stats without a reload", async () => {
    document.body.innerHTML = "";
    const mount = document.createElement("div");
    document.body.appendChild(mount);
    const ui = new AbhidhammavataraUI(mount, "en", {
      loader: new AvataraDatasetLoader(async () => ({ ok: true, dataset: DATASET })),
      store: new AvataraProgressStore(memoryStorage()),
    });
    await ui.loadAll();
    mount.querySelector<HTMLButtonElement>('[data-av-tab="game"]')!.click();
    await settle();

    const chapter = 10;
    const challenge = DATASET.games.ekavidhadiMatrix.find((c) => c.chapter === chapter)!;
    const select = mount.querySelector<HTMLSelectElement>("[data-game-chapter-filter]")!;
    select.value = String(chapter);
    select.dispatchEvent(new Event("change"));
    mount.querySelector<HTMLButtonElement>('[data-play-mode="ekavidhadi_matrix"]')!.click();
    mount.querySelector<HTMLButtonElement>(`[data-single-choice="${challenge.correctIndex}"]`)!.click();
    mount.querySelector<HTMLButtonElement>('[data-action="submit-answer"]')!.click();
    mount.querySelector<HTMLButtonElement>('[data-action="next-challenge"]')!.click();
    expect(mount.querySelector(".av-summary-card")).not.toBeNull();

    mount.querySelector<HTMLButtonElement>('.av-summary-card [data-action="back-lobby"]')!.click();
    const rows = mount.querySelectorAll(".av-history-table tr");
    expect(rows).toHaveLength(1);
    expect(rows[0]!.textContent).toContain("1/1 (100%)");
    const stats = [...mount.querySelectorAll('.av-game-mode-card[data-mode="ekavidhadi_matrix"] .av-mode-stats strong')].map((e) => e.textContent);
    expect(Number(stats[0])).toBeGreaterThan(0);
    expect(stats[2]).toBe("100%");
  });
});
