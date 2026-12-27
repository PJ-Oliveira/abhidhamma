import { vi } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

export const indexHtml = readFileSync(resolve(process.cwd(), 'index.html'), 'utf-8');
export const dossierHtml = readFileSync(resolve(process.cwd(), 'data/dossiers/sukkhavipassaka.html'), 'utf-8');

/** Tracks listeners added to window/document so that module re-imports do not leak handlers between tests. */
export function trackListeners() {
  const added: Array<[EventTarget, string, EventListenerOrEventListenerObject, any]> = [];
  const wrap = (target: EventTarget) => {
    const orig = target.addEventListener.bind(target);
    return vi.spyOn(target, 'addEventListener').mockImplementation(((type: string, l: any, o?: any) => {
      added.push([target, type, l, o]);
      orig(type, l, o);
    }) as any);
  };
  const spies = [wrap(window), wrap(document)];
  return {
    dispose() {
      for (const [target, type, l, o] of added) target.removeEventListener(type, l, o);
      added.length = 0;
      spies.forEach((s) => s.mockRestore());
    },
  };
}

export function chunk(base: number, n = 2) {
  const out: any[] = [];
  for (let i = 0; i < n; i++) {
    out.push({
      id: base + i,
      rend: i === 0 ? 'chapter' : 'bodytext',
      paranum: i === 0 ? null : String(base + i),
      pali: `Pali ${base + i}`,
      en: `English ${base + i}`,
      pt: `Portugues ${base + i}`,
      es: `Espanol ${base + i}`,
    });
  }
  return out;
}

export const MANIFEST = {
  groups: {
    abhidhamma: [
      {
        id: 'dhammasangani',
        title: 'Dhammasaṅgaṇī',
        parts: {
          mula: {
            label: 'Mūla',
            count: 30,
            chunkStarts: [1, 11, 21],
            files: ['mula__0.json', 'mula__1.json', 'mula__2.json'],
            toc: [
              { id: 1, rend: 'chapter', text: '1. Cittuppāda' },
              { id: 5, rend: 'bodytext', text: 'not a chapter' },
              { id: 15, rend: 'chapter', text: '2. Rūpa' },
              { id: 25, rend: 'chapter', text: '3. Nikkhepa' },
            ],
          },
          attha: { label: 'Aṭṭhakathā', count: 2, files: ['attha__0.json'], toc: [] },
          ghost: null,
        },
      },
      {
        id: 'single',
        title: 'Single Part Work',
        parts: { tika: { label: 'Ṭīkā', count: 2, files: ['tika__0.json'], toc: [] } },
      },
      {
        id: 'countwork',
        title: 'Count Work',
        parts: {
          mula: {
            label: 'Mūla',
            count: 20,
            files: ['c__0.json', 'c__1.json'],
            toc: [
              { id: 1, rend: 'chapter', text: '1. First' },
              { id: 12, rend: 'chapter', text: '2. Second' },
              { id: 25, rend: 'chapter', text: '3. Third' },
            ],
          },
          // chunkStarts length differs from files length -> must be ignored in favour of count
          tika: {
            label: 'Ṭīkā',
            count: 20,
            chunkStarts: [1],
            files: ['k__0.json', 'k__1.json'],
            toc: [{ id: 12, rend: 'chapter', text: '1. Mismatch' }],
          },
          // no count: always chunk 0
          attha: {
            label: 'Aṭṭhakathā',
            count: 0,
            files: ['n__0.json', 'n__1.json'],
            toc: [{ id: 99, rend: 'chapter', text: '1. NoCount' }],
          },
          // no files at all
          anutika: {
            label: 'Anuṭīkā',
            count: 7,
            files: [],
            toc: [{ id: 3, rend: 'chapter', text: '1. Empty' }],
          },
        },
      },
    ],
    outros: [
      { id: 'outro', title: 'Outro Work', parts: { mula: { label: 'Mūla', count: 2, files: ['o__0.json'], toc: [] } } },
    ],
    visuddhimagga: [
      { id: 'visu', title: 'Visu Work', parts: { mula: { label: 'Mūla', count: 2, files: ['v__0.json'], toc: [] } } },
    ],
    comentarios: [
      {
        id: 'the-buddhas-path',
        title: "The Buddha's Path",
        languages: ['en', 'pt', 'es'],
        parts: {
          texto: {
            label: 'Texto',
            count: 4,
            files: ['texto__0.json'],
            toc: [
              { id: 1, rend: 'chapter', text: '1. Preface', pt: 'Prefácio', es: 'Prefacio', chunk: 0 },
              { id: 3, rend: 'chapter', text: '2. Chapter Two', pt: '2. Capítulo Dois', es: 'Capítulo Dos', chunk: 0 },
              { id: 7, rend: 'chapter', text: '3. Same', pt: 'same', es: 'SAME', chunk: 0 },
              { id: 8, rend: 'chapter', text: '4. NoTrans', chunk: 0 },
            ],
          },
        },
      },
      {
        id: 'bilingual-comm',
        title: 'Bilingual Comm',
        languages: ['en', 'pt'],
        parts: {
          texto: {
            label: 'Texto',
            count: 2,
            files: ['b__0.json'],
            toc: [{ id: 1, rend: 'chapter', text: '1. Intro', pt: 'Introdução', es: 'Introducción', chunk: 0 }],
          },
        },
      },
    ],
  },
};

export const COMM_CHUNK = [
  { id: 1, rend: 'chapter', paranum: null, pali: '1. Preface', en: '1. Preface', pt: '1. <i>Prefácio Seg</i>', es: '1. Prefacio Seg' },
  { id: 2, rend: 'bodytext', paranum: null, pali: 'Dhamma is real.', en: 'Dhamma is real.', pt: 'O Dhamma é real.', es: '' },
  { id: 3, rend: 'chapter', paranum: null, pali: '2. Chapter Two', en: '2. Chapter Two', pt: '2. Capítulo Dois Seg', es: '2. Capítulo Dos Seg' },
  { id: 7, rend: 'chapter', paranum: null, pali: '3. Same', en: '3. Same', pt: '3. SAME', es: 'same' },
  { id: 8, rend: 'chapter', paranum: null, pali: '4. NoTrans', en: '4. NoTrans', pt: '', es: '' },
];

export type Router = (url: string) => Response | Promise<Response> | undefined;

export interface FetchHarness {
  calls: string[];
  fetch: ReturnType<typeof vi.fn>;
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

/** Default router: manifest + works + dossier + benign empties; everything unknown is 404. */
export function defaultRoute(url: string, manifest: unknown = MANIFEST): Response {
  if (url.endsWith('data/manifest.json') && !url.includes('search')) return json(manifest);
  if (url.endsWith('data/search/index.json')) return json({ version: 2, blockSize: 1024, blocks: 0, parts: [], shards: {} });
  if (url.includes('data/dossiers/sukkhavipassaka.html')) return new Response(dossierHtml, { status: 200 });
  if (url.includes('data/works/dhammasangani/mula__0.json')) return json(chunk(1));
  if (url.includes('data/works/dhammasangani/mula__1.json')) return json(chunk(11));
  if (url.includes('data/works/dhammasangani/mula__2.json')) return json(chunk(21));
  if (url.includes('data/works/dhammasangani/attha__0.json')) return json(chunk(1));
  if (url.includes('data/works/single/tika__0.json')) return json(chunk(1));
  if (/data\/works\/countwork\//.test(url)) return json(chunk(1));
  if (/data\/works\/(outro|visu)\//.test(url)) return json(chunk(1));
  if (url.includes('data/works/the-buddhas-path/texto__0.json')) return json(COMM_CHUNK);
  if (url.includes('data/works/bilingual-comm/b__0.json')) return json(COMM_CHUNK.slice(0, 2));
  if (url.includes('data/works/')) return new Response('missing', { status: 404 });
  if (url.includes('data/dictionary/') || url.includes('data/srs/') || url.includes('data/search/')) {
    return json({ entries: [], cards: [], shards: {}, chapters: [], version: 1 });
  }
  return new Response('missing', { status: 404 });
}

export function installFetch(router?: Router, manifest: unknown = MANIFEST): FetchHarness {
  const calls: string[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    const custom = router?.(url);
    if (custom) return custom;
    return defaultRoute(url, manifest);
  });
  (globalThis as any).fetch = fn;
  return { calls, fetch: fn };
}

export interface BootOptions {
  hash?: string;
  storage?: Record<string, string>;
  router?: Router;
  manifest?: unknown;
  width?: number;
  html?: string;
  waitFor?: () => void;
  skipWait?: boolean;
  beforeImport?: () => void;
}

export async function waitUntil(fn: () => void, timeout = 3000): Promise<void> {
  await vi.waitFor(fn, { timeout, interval: 5 });
}

export function setWidth(w: number): void {
  Object.defineProperty(window, 'innerWidth', { value: w, configurable: true, writable: true });
}

export function setHeight(h: number): void {
  Object.defineProperty(window, 'innerHeight', { value: h, configurable: true, writable: true });
}

let bootTracker: ReturnType<typeof trackListeners> | null = null;
/** Detaches every window/document listener registered by previously booted app instances. */
export function disposeBoot(): void {
  bootTracker?.dispose();
  bootTracker = null;
}

/** Bound early, so that a test with a fake clock does not stop it. */
const realTimeout = setTimeout.bind(globalThis);

export async function bootApp(opts: BootOptions = {}): Promise<FetchHarness> {
  disposeBoot();
  // A change of address by the previous test may still have its hashchange event on the way.
  await new Promise((done) => realTimeout(done, 0));
  bootTracker = trackListeners();
  vi.resetModules();
  document.documentElement.removeAttribute('style');
  document.documentElement.removeAttribute('lang');
  document.documentElement.innerHTML = opts.html ?? indexHtml;
  localStorage.clear();
  for (const [k, v] of Object.entries(opts.storage ?? {})) localStorage.setItem(k, v);
  setWidth(opts.width ?? 1024);
  setHeight(768);
  Element.prototype.scrollIntoView = vi.fn();
  history.replaceState(null, '', opts.hash ?? '#');
  const h = installFetch(opts.router, opts.manifest ?? MANIFEST);
  opts.beforeImport?.();
  await import('../../src/app.js');
  if (!opts.skipWait) {
    await waitUntil(() => {
      if (document.querySelector('#tree ul') === null) throw new Error('tree not rendered');
    });
  }
  if (opts.waitFor) await waitUntil(opts.waitFor);
  return h;
}

export const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => {
  const e = document.querySelector<T>(sel);
  if (!e) throw new Error(`missing ${sel}`);
  return e;
};
export const $$ = <T extends HTMLElement = HTMLElement>(sel: string): T[] => Array.from(document.querySelectorAll<T>(sel));

export function openWorkByTree(workId: string, partKey: string): void {
  $(`.node-label.leaf[data-work-id="${workId}"][data-part-key="${partKey}"]`).click();
}
