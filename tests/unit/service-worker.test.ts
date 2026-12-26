/** Runs service-worker.js itself against a small in-memory copy of the browser APIs that it uses. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { CORE_ASSETS } from '../../src/offline-assets.js';
import { APP_OFFLINE_CACHE_NAME } from '../../src/abhidhamma-srs/offline-store.js';

const ROOT = path.resolve(__dirname, '../..');
const SOURCE = fs.readFileSync(path.join(ROOT, 'service-worker.js'), 'utf8');
const SITE = 'https://site.test/';

type Handler = (event: any) => void;
let handlers: Record<string, Handler>;
let stored: Map<string, string>;
let network: ReturnType<typeof vi.fn>;

const absolute = (request: any) => new URL(typeof request === 'string' ? request : request.url, SITE).href;

function boot(files: Record<string, string | number>) {
  handlers = {};
  stored = new Map();
  network = vi.fn(async (request: any) => {
    const answer = files[absolute(request).replace(SITE, '')];
    if (answer === undefined) throw new TypeError('offline');
    return typeof answer === 'number' ? new Response('', { status: answer }) : new Response(answer);
  });
  const match = async (request: any, options?: { ignoreSearch?: boolean }) => {
    const url = absolute(request);
    const bare = (u: string) => (options?.ignoreSearch ? u.split('?')[0] : u);
    const key = [...stored.keys()].find((k) => bare(k) === bare(url));
    return key === undefined ? undefined : new Response(stored.get(key));
  };
  const cache = {
    match,
    put: async (request: any, response: Response) => void stored.set(absolute(request), await response.text()),
    addAll: async (urls: string[]) => void urls.forEach((u) => stored.set(absolute(u), 'installed')),
  };
  const self = { addEventListener: (type: string, handler: Handler) => (handlers[type] = handler), skipWaiting: vi.fn(), location: new URL(SITE) };
  new Function('self', 'caches', 'fetch', SOURCE)(self, { open: async () => cache, match, keys: async () => [] }, network);
}

/** Fires an event and waits for what the worker asked to be waited for. */
async function fire(type: string, event: object = {}): Promise<void> {
  const waits: Promise<unknown>[] = [];
  handlers[type]!({ waitUntil: (p: Promise<unknown>) => waits.push(p), ...event });
  await Promise.all(waits);
}

async function request(url: string): Promise<string | undefined> {
  let answer: Promise<Response | undefined> | undefined;
  handlers.fetch!({ request: new Request(SITE + url), respondWith: (p: Promise<Response>) => (answer = p) });
  return (await answer)?.text();
}

beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));

describe('service worker', () => {
  it('and the page agree on the cache and on the files of the app', () => {
    const list = /const CORE_ASSETS = (\[[\s\S]*?\]);/.exec(SOURCE)![1]!;
    expect(new Function(`return ${list}`)()).toEqual(CORE_ASSETS);
    expect(SOURCE).toContain(`const CACHE_NAME = '${APP_OFFLINE_CACHE_NAME}'`);
  });

  it('the list has every module that the page can import, and only files that exist', () => {
    const modules = new Set<string>();
    const visit = (file: string) => {
      if (modules.has(file)) return;
      modules.add(file);
      const code = fs.readFileSync(path.join(ROOT, file), 'utf8');
      for (const [, target] of code.matchAll(/(?:from\s*|import\s*\(?\s*)["'](\.[^"'?]+)[^"']*["']/g)) {
        visit(path.posix.join(path.posix.dirname(file), target!));
      }
    };
    visit('js/app.js');
    expect(modules.size).toBeGreaterThan(30);
    expect([...modules].filter((m) => !CORE_ASSETS.includes(`./${m}`))).toEqual([]);
    expect(CORE_ASSETS.filter((a) => a !== './' && !fs.existsSync(path.join(ROOT, a)))).toEqual([]);
    expect(new Set(CORE_ASSETS).size).toBe(CORE_ASSETS.length);
  });

  it('installing stores the app only; the library follows when the page asks for it', async () => {
    const manifest = { groups: { g: [{ id: 'w', parts: { mula: { files: ['a.json', 'gone.json'] }, tika: { files: ['b.json'] } } }] } };
    boot({ 'data/manifest.json': JSON.stringify(manifest), 'data/works/w/a.json': 'A', 'data/works/w/b.json': 'B', 'data/works/w/gone.json': 404 });
    await fire('install');
    expect(stored.size).toBe(CORE_ASSETS.length);
    expect(network).not.toHaveBeenCalled();
    await fire('message', { data: { type: 'something-else' } });
    await fire('message', { data: null });
    expect(network).not.toHaveBeenCalled();
    await fire('message', { data: { type: 'precache-corpus' } });
    expect([...stored.keys()].filter((k) => k.includes('/works/'))).toEqual([`${SITE}data/works/w/a.json`, `${SITE}data/works/w/b.json`]);
    // a second visit downloads only what is missing
    network.mockClear();
    await fire('message', { data: { type: 'precache-corpus' } });
    expect(network.mock.calls.map(([u]) => u)).toEqual(['./data/manifest.json', './data/works/w/gone.json']);
  });

  it('offline, a module comes from the same release when that is stored, else from any', async () => {
    boot({});
    stored.set(`${SITE}js/state.js`, 'installed copy');
    stored.set(`${SITE}js/state.js?v=2`, 'release 2');
    expect(await request('js/state.js?v=2')).toBe('release 2');
    expect(await request('js/state.js?v=9')).toBe('installed copy');
  });
});
