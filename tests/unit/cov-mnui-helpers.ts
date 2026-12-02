import { MnemonicLabUI } from "../../src/mnemonic-lab/ui.js";

export type Lang = "pt" | "en" | "es";

/** Mounts a fresh Mnemonic Lab UI in the document and returns host + instance. */
export function mountLab(lang: Lang | string = "pt", level?: 1 | 2 | 3): { host: HTMLElement; ui: MnemonicLabUI } {
  document.body.innerHTML = "";
  const host = document.createElement("div");
  document.body.appendChild(host);
  const ui = new MnemonicLabUI(host, lang as Lang);
  ui.init();
  if (level) setLevel(host, level);
  return { host, ui };
}

export function setLevel(host: HTMLElement, level: 1 | 2 | 3): void {
  const btn = host.querySelector<HTMLButtonElement>(`[data-set-level="${level}"]`);
  if (!btn) throw new Error("missing level button " + level);
  if (btn.getAttribute("aria-pressed") !== "true") btn.click();
}

export function q<T extends Element = HTMLElement>(host: ParentNode, sel: string): T {
  const el = host.querySelector<T>(sel);
  if (!el) throw new Error("selector not found: " + sel);
  return el;
}

export function qa<T extends Element = HTMLElement>(host: ParentNode, sel: string): T[] {
  return Array.from(host.querySelectorAll<T>(sel));
}

export function click(host: ParentNode, sel: string): void {
  q<HTMLElement>(host, sel).click();
}

export function chapter(host: HTMLElement, ch: number): void {
  click(host, `[data-bin-chapter="${ch}"]`);
}

/** Deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Snapshot of pressed nary switch buttons as a signature string. */
export function naryState(host: ParentNode): string {
  return qa<HTMLButtonElement>(host, '[data-nary-key][aria-pressed="true"]')
    .map((b) => `${b.dataset.naryKey}=${b.dataset.naryVal}`)
    .join("|");
}

/** Lets the fire-and-forget vault hydration of a mounted lab finish so it cannot leak into the next test. */
export async function settle(rounds = 25): Promise<void> {
  for (let i = 0; i < rounds; i++) await new Promise((r) => setTimeout(r, 0));
  localStorage.clear();
}
