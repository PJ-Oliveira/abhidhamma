/** Runs service-worker.js itself against a small in-memory copy of the browser APIs that it uses. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { CORE_ASSETS } from '../../src/offline-assets.js';
import { APP_OFFLINE_CACHE_NAME, VAULT_CACHE_NAME, VAULT_SNAPSHOT_PATH } from '../../src/abhidhamma-srs/offline-store.js';
import { IN_BROWSER } from '../setup/environment.js';

const ROOT = path.resolve(__dirname, '../..');
const SOURCE = fs.readFileSync(path.join(ROOT, 'service-worker.js'), 'utf8');
const SITE = 'https://site.test/';

type Handler = (event: any) => void;
let handlers: Record<string, Handler>;
let stored: Map<string, string>;
let network: ReturnType<typeof vi.fn>;
let cache: Record<string, any>;
let caches: Record<string, any>;
let self: Record<string, any>;

const absolute = (request: any) => new URL(typeof request === 'string' ? request : request.url, SITE).href;

async function boot(files: Record<string, string | number>) {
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
  cache = {
    match,
    put: async (request: any, response: Response) => void stored.set(absolute(request), await response.text()),
    addAll: async (urls: string[]) => void urls.forEach((u) => stored.set(absolute(u), 'installed')),
  };
  caches = { open: vi.fn(async () => cache), match, keys: async () => [], delete: vi.fn(async () => true) };
  self = {
    addEventListener: (type: string, handler: Handler) => (handlers[type] = handler),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn(async () => {}), matchAll: vi.fn(async () => []) },
  };
  if (IN_BROWSER) {
    new Function('self', 'caches', 'fetch', SOURCE)(self, caches, network);
    return;
  }
  // Loaded as a module, so that its coverage is measured.
  vi.stubGlobal('self', self);
  vi.stubGlobal('caches', caches);
  vi.stubGlobal('fetch', network);
  vi.resetModules();
  await import(/* @vite-ignore */ path.join(ROOT, 'service-worker.js'));
}

/** Fires an event and waits for what the worker asked to be waited for. */
async function fire(type: string, event: object = {}): Promise<void> {
  const waits: Promise<unknown>[] = [];
  handlers[type]!({ waitUntil: (p: Promise<unknown>) => waits.push(p), ...event });
  await Promise.all(waits);
}

/** The answer of the worker, or null when it leaves the request to the browser. */
async function respond(target: string | Partial<Request>): Promise<Response | null> {
  let answer: Promise<Response> | null = null;
  const waits: Promise<unknown>[] = [];
  const request = typeof target === 'string' ? new Request(new URL(target, SITE)) : target;
  handlers.fetch!({ request, respondWith: (p: Promise<Response>) => (answer = p), waitUntil: (p: Promise<unknown>) => waits.push(p) });
  try {
    return await answer;
  } finally {
    for (const wait of waits) await wait; // more are added while the first ones run
  }
}
const request = async (url: string) => (await respond(url))?.text();

beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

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
    await boot({ 'data/manifest.json': JSON.stringify(manifest), 'data/works/w/a.json': 'A', 'data/works/w/b.json': 'B', 'data/works/w/gone.json': 404 });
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
    await boot({});
    stored.set(`${SITE}js/state.js`, 'installed copy');
    stored.set(`${SITE}js/state.js?v=2`, 'release 2');
    expect(await request('js/state.js?v=2')).toBe('release 2');
    expect(await request('js/state.js?v=9')).toBe('installed copy');
    expect(await respond('js/never-seen.js')).toBeUndefined();
  });

  it('the page, its code and the deck come from the network first, wherever the site is', async () => {
    const fresh = ['', 'folder/', 'folder/index.html', 'js/app.js?v=2', 'css/style.css?v=2', 'data/srs/abhidhamma_cards.json'];
    await boot(Object.fromEntries(fresh.map((url) => [url, `new ${url}`])));
    for (const url of fresh) {
      stored.set(SITE + url, 'old');
      expect(await request(url)).toBe(`new ${url}`);
      expect(stored.get(SITE + url)).toBe(`new ${url}`);
    }
  });

  it('on localhost everything comes from the network first; a failed answer is passed on but not stored', async () => {
    await boot({});
    network.mockImplementation(async (r: Request) => (r.url.endsWith('gone') ? new Response('', { status: 404 }) : new Response('new')));
    for (const host of ['localhost:8000', '127.0.0.1']) {
      const url = `http://${host}/data/a.json`;
      stored.set(url, 'old');
      expect(await request(url)).toBe('new');
      expect((await respond(`http://${host}/gone`))!.status).toBe(404);
      expect(stored.has(`http://${host}/gone`)).toBe(false);
    }
  });

  it('texts come from the cache at once, and the copy is refreshed behind', async () => {
    await boot({ 'data/a.json': 'new', 'data/b.json': 'b', 'data/broken.json': 500 });
    stored.set(`${SITE}data/a.json`, 'old');
    expect(await request('data/a.json')).toBe('old');
    expect(await request('data/a.json')).toBe('new');
    expect(await request('data/b.json')).toBe('b');
    expect(stored.get(`${SITE}data/b.json`)).toBe('b');
    expect((await respond('data/broken.json'))!.status).toBe(500);
    expect(stored.has(`${SITE}data/broken.json`)).toBe(false);
    stored.set(`${SITE}data/offline.json`, 'kept');
    expect(await request('data/offline.json')).toBe('kept'); // the refresh fails without a sound
  });

  it('offline, an unknown address opens the app; a missing file fails as it would without the worker', async () => {
    await boot({});
    stored.set(`${SITE}index.html`, 'the app');
    const page = (accept?: string) => ({ method: 'GET', url: `${SITE}some/page`, headers: new Headers(accept ? { accept } : {}) });
    expect(await (await respond(page('text/html,*/*')))!.text()).toBe('the app');
    await expect(respond(page('image/png'))).rejects.toThrow('offline');
    await expect(respond(page())).rejects.toThrow('offline');
    stored.clear();
    await expect(respond(page('text/html'))).rejects.toThrow('offline');
  });

  it('a full disk does not break an answer', async () => {
    await boot({ 'js/app.js': 'code', 'data/a.json': 'text' });
    cache.put = async () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    expect(await request('js/app.js')).toBe('code');
    expect(await request('data/a.json')).toBe('text');
  });

  it('leaves everything that is not a plain download to the browser', async () => {
    await boot({});
    expect(await respond({ method: 'POST', url: `${SITE}form` })).toBeNull();
    expect(await respond({ method: 'GET', url: 'chrome-extension://abc/x.js' })).toBeNull();
    expect(network).not.toHaveBeenCalled();
  });

  it('answers for the saved progress from its own cache only', async () => {
    await boot({});
    const empty = (await respond(VAULT_SNAPSHOT_PATH))!;
    expect([empty.status, await empty.json()]).toEqual([404, null]);
    expect(caches.open).toHaveBeenLastCalledWith(VAULT_CACHE_NAME);
    stored.set(new URL(VAULT_SNAPSHOT_PATH, SITE).href, '{"saved":true}');
    expect(await request(VAULT_SNAPSHOT_PATH)).toBe('{"saved":true}');
    expect(network).not.toHaveBeenCalled();
  });

  it('a new release removes old caches, never the saved progress, and reloads the open pages', async () => {
    await boot({});
    caches.keys = async () => ['abhidhamma-cache-v1', APP_OFFLINE_CACHE_NAME, VAULT_CACHE_NAME, 'abhidhamma-cache-v2'];
    const open = { url: `${SITE}#/a`, navigate: vi.fn(async () => {}) };
    const refused = { url: `${SITE}#/b`, navigate: vi.fn(async () => { throw new TypeError('not allowed'); }) };
    self.clients.matchAll = vi.fn(async () => [refused, open]);
    await fire('activate');
    expect(caches.delete.mock.calls).toEqual([['abhidhamma-cache-v1'], ['abhidhamma-cache-v2']]);
    expect(self.clients.claim).toHaveBeenCalledTimes(1);
    expect(open.navigate).toHaveBeenCalledWith(open.url);

    // the first installation has nothing to remove and does not reload the page
    caches.keys = async () => [APP_OFFLINE_CACHE_NAME];
    open.navigate.mockClear();
    await fire('activate');
    expect(open.navigate).not.toHaveBeenCalled();
  });

  it('a failed installation or download is logged and does not stop the worker', async () => {
    await boot({ 'data/manifest.json': 500 });
    cache.addAll = async () => {
      throw new TypeError('one file missing');
    };
    await fire('install');
    expect(self.skipWaiting).toHaveBeenCalled();
    expect((console.error as any).mock.calls).toEqual([['[SW] Install cache failed:', expect.any(TypeError)]]);
    await fire('message', { data: { type: 'precache-corpus' } });
    expect([stored.size, (console.error as any).mock.calls.length]).toEqual([0, 1]);
    await boot({ 'data/manifest.json': 'not json' });
    await fire('message', { data: { type: 'precache-corpus' } });
    expect(console.error).toHaveBeenLastCalledWith('[SW] Precache error:', expect.any(SyntaxError));
    // one text that cannot be downloaded does not stop the others
    await boot({ 'data/manifest.json': '{"groups":{"g":[{"id":"w","parts":{"mula":{"files":["off.json","a.json"]}}}]}}', 'data/works/w/a.json': 'A' });
    await fire('message', { data: { type: 'precache-corpus' } });
    expect([...stored.keys()]).toEqual([`${SITE}data/works/w/a.json`]);
  });
});
