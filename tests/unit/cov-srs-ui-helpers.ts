/** Shared fixtures/mocks for the cov-srs-ui-*.test.ts suites (not a test file itself). */
import { vi } from 'vitest';
import { AbhidhammaSrsUI } from '../../src/abhidhamma-srs/ui.js';
import type { AbhidhammaCard, AbhidhammaChapterMeta, AbhidhammaDataset, Lang } from '../../src/abhidhamma-srs/types.js';

export const NOW = new Date(2026, 5, 15, 12, 0, 0).getTime(); // local noon 2026-06-15
export const DAY = 86_400_000;
export const TODAY = '2026-06-15';
export const L = (s: string) => ({ pt: `${s} PT`, en: `${s} EN`, es: `${s} ES` });

export function mkCard(id: string, chapter = 1, tier: AbhidhammaCard['tier'] = 'atom', extra: Partial<AbhidhammaCard> = {}): AbhidhammaCard {
  return {
    id, chapter, axis: 'citta', tier, requires: [], paliTerm: `pali-${id}`, categoryLabel: L(`cat-${id}`),
    prompt: L(`prompt-${id}`), answer: L(`answer-${id}`), source: {}, ...extra,
  } as AbhidhammaCard;
}
export function mkChapter(chapter: number, unlockPrevAtomPct = 0, houseUnlockAtomPct = 50): AbhidhammaChapterMeta {
  return { chapter, paliTitle: `Pali${chapter}`, title: L(`Title${chapter}`), subtitle: L(`Sub${chapter}`), unlockPrevAtomPct, houseUnlockAtomPct };
}
export const dataset = (cards: AbhidhammaCard[], chapters: AbhidhammaChapterMeta[] = [mkChapter(1)]): AbhidhammaDataset => ({ version: 1, chapters, cards });

export class FakeBC {
  static all: FakeBC[] = [];
  static throwOnNew = false;
  static posts: Array<{ name: string; data: unknown }> = [];
  listeners: Array<() => void> = [];
  unref = vi.fn();
  closed = false;
  constructor(public name: string) {
    if (FakeBC.throwOnNew) throw new Error('bc');
    FakeBC.all.push(this);
  }
  addEventListener(_t: string, cb: () => void) { this.listeners.push(cb); }
  postMessage(data: unknown) { FakeBC.posts.push({ name: this.name, data }); }
  close() { this.closed = true; }
  /** the long-lived channel opened by the UI (the ones created by persistOfflineProgress have no listeners) */
  static uiChannel() { return FakeBC.all.filter((c) => c.listeners.length > 0).pop(); }
}

type Added = [EventTarget, string, EventListenerOrEventListenerObject];
let added: Added[] = [];
let overlays: HTMLElement[] = [];

/** Call in beforeEach: fake Date/setTimeout, FakeBC, URL blob stubs, listener tracking, fixed clock. */
export function setupEnv(): void {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  vi.setSystemTime(NOW);
  FakeBC.all = [];
  FakeBC.posts = [];
  FakeBC.throwOnNew = false;
  vi.stubGlobal('BroadcastChannel', FakeBC);
  (URL as any).createObjectURL = vi.fn(() => 'blob:mock');
  (URL as any).revokeObjectURL = vi.fn();
  added = [];
  overlays = [];
  for (const target of [document, window] as EventTarget[]) {
    const orig = target.addEventListener.bind(target);
    vi.spyOn(target, 'addEventListener').mockImplementation(((t: string, l: EventListenerOrEventListenerObject, o?: unknown) => {
      added.push([target, t, l]);
      orig(t, l, o as never);
    }) as never);
  }
  localStorage.clear();
}

export function teardownEnv(): void {
  for (const [target, type, l] of added) target.removeEventListener(type, l);
  added = [];
  for (const o of overlays) o.remove();
  overlays = [];
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  (window as any).confirm = undefined;
  delete (window as any).confirm;
}

export const flush = async () => { await vi.advanceTimersByTimeAsync(0); };

export interface Mounted { ui: AbhidhammaSrsUI; host: HTMLElement; overlay: HTMLElement; fetchMock: ReturnType<typeof vi.fn> }

export async function mountUi(ds: AbhidhammaDataset | unknown, lang: Lang = 'en', opts: { fetchFails?: boolean; init?: boolean } = {}): Promise<Mounted> {
  const fetchMock = vi.fn(async () => {
    if (opts.fetchFails) throw new Error('network down');
    return new Response(JSON.stringify(ds), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  const overlay = document.createElement('div');
  overlay.id = 'reader-srs';
  overlay.style.display = 'flex';
  const host = document.createElement('div');
  overlay.appendChild(host);
  document.body.appendChild(overlay);
  overlays.push(overlay);
  const ui = new AbhidhammaSrsUI(host, lang);
  if (opts.init !== false) {
    await ui.init();
    await flush();
  }
  return { ui, host, overlay, fetchMock };
}

export const $ = <T extends HTMLElement = HTMLElement>(root: ParentNode, sel: string) => root.querySelector<T>(sel)!;
export const $$ = <T extends HTMLElement = HTMLElement>(root: ParentNode, sel: string) => [...root.querySelectorAll<T>(sel)];
export const text = (root: ParentNode, sel: string) => ($(root, sel)?.textContent ?? '').replace(/\s+/g, ' ').trim();
export const click = (root: ParentNode, sel: string) => $(root, sel).click();
export const key = (k: string, init: KeyboardEventInit = {}, target: EventTarget = document) => {
  const ev = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(ev);
  return ev;
};
export const ls = (k: string) => JSON.parse(localStorage.getItem(k) ?? 'null');
export const K = {
  states: 'atp.abhidhamma.anki.cards.v1',
  stats: 'atp.abhidhamma.anki.stats.v1',
  config: 'atp.abhidhamma.anki.config.v1',
  mnemonics: 'atp.abhidhamma.anki.mnemonics.v1',
};
