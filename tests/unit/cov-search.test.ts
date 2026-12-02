import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { t } from '../../src/i18n.js';
import { trackListeners } from './cov-shell-helpers.js';

type Hit = { snippet: string; workId: string; partKey: string; chunk?: number; segId: number };
const H = (n: number, over: Partial<Hit> = {}): Hit => ({ snippet: `snip${n}`, workId: 'w', partKey: 'p', chunk: 0, segId: n, ...over });

let shards: Record<string, any>;
let manifest: any;
let calls: string[];
let tracker: ReturnType<typeof trackListeners>;
let input: HTMLInputElement;
let results: HTMLElement;
let onOpen: ReturnType<typeof vi.fn>;

function install(opts: { manifestStatus?: number; manifestThrows?: boolean; shardStatus?: Record<string, number>; shardThrows?: string[] } = {}) {
  calls = [];
  globalThis.fetch = vi.fn(async (u: any) => {
    const url = String(u);
    calls.push(url);
    if (url === 'data/search/manifest.json') {
      if (opts.manifestThrows) throw new Error('net');
      return new Response(JSON.stringify(manifest), { status: opts.manifestStatus ?? 200 });
    }
    const file = decodeURIComponent(url.replace('data/search/', ''));
    if (opts.shardThrows?.includes(file)) throw new Error('net');
    const st = opts.shardStatus?.[file] ?? 200;
    return new Response(JSON.stringify(shards[file]), { status: st });
  }) as any;
}

async function mount() {
  vi.resetModules();
  const { initSearchPanel } = await import('../../src/search.js');
  input = document.createElement('input');
  results = document.createElement('div');
  document.body.append(input, results);
  onOpen = vi.fn();
  initSearchPanel(input, results, onOpen as any);
}
const type = async (v: string) => {
  input.value = v;
  input.dispatchEvent(new Event('input'));
  await vi.advanceTimersByTimeAsync(250);
  await vi.advanceTimersByTimeAsync(0);
};
const items = () => Array.from(results.querySelectorAll<HTMLElement>('.side-item')).map((e) => e.textContent);

describe('search.ts', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    tracker = trackListeners();
    manifest = { shards: { c: 'shard_c.json', ā: 'shard_ā.json', k: 'shard k.json' } };
    shards = {};
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    tracker.dispose();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('initial state with a manifest: shows typeToSearch hint; with empty query after typing too', async () => {
    install();
    await mount();
    await vi.advanceTimersByTimeAsync(0);
    expect(results.textContent).toBe(t('typeToSearch', 'en'));
    expect(results.querySelector('p.side-empty')).not.toBeNull();
    expect(new Set(calls)).toEqual(new Set(['data/search/manifest.json']));
    await type('   ');
    expect(new Set(calls)).toEqual(new Set(['data/search/manifest.json']));
    expect(results.textContent).toBe(t('typeToSearch', 'en'));
  });

  it.each([
    ['HTTP error', { manifestStatus: 500 }],
    ['network error', { manifestThrows: true }],
  ])('manifest unavailable (%s) -> dictNotReady, warning, and manifest is not refetched', async (_n, o) => {
    install(o as any);
    await mount();
    await vi.advanceTimersByTimeAsync(0);
    expect(results.textContent).toBe(t('dictNotReady', 'en'));
    const before = calls.length;
    await type('citta');
    expect(results.textContent).toBe(t('dictNotReady', 'en'));
    expect(calls.length).toBe(before);
    expect(console.warn).toHaveBeenCalled();
  });

  it('debounces input by 250ms and renders hits as activatable items that call onOpenResult(hit)', async () => {
    shards['shard_c.json'] = { postings: { citta: [0, 1] }, segments: [H(1), H(2)] };
    install();
    await mount();
    await vi.advanceTimersByTimeAsync(0);
    input.value = 'Citta';
    input.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(249);
    expect(calls.filter((c) => c.includes('shard'))).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    await vi.advanceTimersByTimeAsync(0);
    expect(items()).toEqual(['snip1', 'snip2']);
    expect(calls).toContain('data/search/shard_c.json');
    const first = results.querySelector<HTMLElement>('.side-item')!;
    expect(first.getAttribute('role')).toBe('button');
    first.click();
    expect(onOpen).toHaveBeenCalledWith(H(1));
  });

  it('typing twice within the window only runs the last query', async () => {
    shards['shard_c.json'] = { postings: { citta: [0], cetana: [1] }, segments: [H(1), H(2)] };
    install();
    await mount();
    await vi.advanceTimersByTimeAsync(0);
    input.value = 'citta';
    input.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(100);
    input.value = 'cetana';
    input.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(250);
    await vi.advanceTimersByTimeAsync(0);
    expect(items()).toEqual(['snip2']);
  });

  it('no hits -> noResults; punctuation/digit-only query -> noResults without loading a shard', async () => {
    shards['shard_c.json'] = { postings: { citta: [0] }, segments: [H(1)] };
    install();
    await mount();
    await vi.advanceTimersByTimeAsync(0);
    await type('cxyz');
    expect(results.textContent).toBe(t('noResults', 'en'));
    calls.length = 0;
    await type('123 ..');
    expect(results.textContent).toBe(t('noResults', 'en'));
    expect(calls).toEqual([]);
  });

  it('shows the loading text while a shard is being fetched', async () => {
    install();
    await mount();
    await vi.advanceTimersByTimeAsync(0);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const orig = globalThis.fetch as any;
    globalThis.fetch = vi.fn(async (u: any) => {
      await gate;
      return orig(u);
    }) as any;
    shards['shard_c.json'] = { postings: { citta: [0] }, segments: [H(1)] };
    input.value = 'citta';
    input.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(250);
    expect(results.textContent).toBe(t('loading', 'en'));
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(items()).toEqual(['snip1']);
  });

  it('prefix matching adds extra postings after the exact one; exact token itself is not double-counted', async () => {
    shards['shard_c.json'] = {
      postings: { citta: [2], cittaja: [0], cittuppada: [1], cetana: [3] },
      segments: [H(0), H(1), H(2), H(3)],
    };
    install();
    await mount();
    await vi.advanceTimersByTimeAsync(0);
    await type('citta');
    expect(items()).toEqual(['snip2', 'snip0']);
  });

  it('prefix expansion stops at 50 results and exact >= 50 skips prefix expansion', async () => {
    const segs = Array.from({ length: 120 }, (_, i) => H(i));
    shards['shard_c.json'] = {
      postings: { ca: Array.from({ length: 30 }, (_, i) => i), caa: Array.from({ length: 40 }, (_, i) => 30 + i), cab: [100, 101] },
      segments: segs,
    };
    install();
    await mount();
    await vi.advanceTimersByTimeAsync(0);
    await type('ca');
    expect(items()).toHaveLength(50);
    expect(items()![49]).toBe('snip49');
    expect(items()).not.toContain('snip100');

    shards['shard_c.json'] = { postings: { ca: Array.from({ length: 60 }, (_, i) => i), cab: [100] }, segments: segs };
    await mount();
    await vi.advanceTimersByTimeAsync(0);
    await type('ca');
    expect(items()).toHaveLength(50);
    expect(items()).not.toContain('snip100');
  });

  it('postings value null for the exact token is treated as empty; inherited keys ("constructor") are not matches', async () => {
    shards['shard_c.json'] = { postings: { citta: null, cittaja: [0] }, segments: [H(0)] };
    install();
    await mount();
    await vi.advanceTimersByTimeAsync(0);
    await type('citta');
    expect(items()).toEqual(['snip0']);
    await type('constructor');
    expect(results.textContent).toBe(t('noResults', 'en'));
  });

  it('posting indexes pointing beyond segments are dropped', async () => {
    shards['shard_c.json'] = { postings: { citta: [0, 9] }, segments: [H(0)] };
    install();
    await mount();
    await vi.advanceTimersByTimeAsync(0);
    await type('citta');
    expect(items()).toEqual(['snip0']);
  });

  it('shard key uses NFC first letter lower-cased (Ā -> ā), file name URL-encoded; shard cached across queries', async () => {
    shards['shard k.json'] = { postings: { kusala: [0] }, segments: [H(0)] };
    shards['shard_ā.json'] = { postings: { ārammaṇa: [0] }, segments: [H(5)] };
    install();
    await mount();
    await vi.advanceTimersByTimeAsync(0);
    await type('Ārammaṇa');
    expect(items()).toEqual(['snip5']);
    expect(calls).toContain('data/search/shard_' + encodeURIComponent('ā') + '.json');
    await type('kusala');
    expect(calls).toContain('data/search/shard%20k.json');
    const n = calls.length;
    await type('kusala');
    expect(calls.length).toBe(n);
  });

  it('missing shard in manifest, HTTP error and network error all yield noResults and are cached as null', async () => {
    manifest.shards.d = 'shard_d.json';
    manifest.shards.e = 'shard_e.json';
    shards['shard_d.json'] = {};
    install({ shardStatus: { 'shard_d.json': 404 }, shardThrows: ['shard_e.json'] });
    await mount();
    await vi.advanceTimersByTimeAsync(0);
    await type('zeta'); // no 'z' entry
    expect(results.textContent).toBe(t('noResults', 'en'));
    expect(calls.filter((c) => c.includes('shard'))).toHaveLength(0);
    await type('delta');
    expect(results.textContent).toBe(t('noResults', 'en'));
    await type('epsilon');
    expect(results.textContent).toBe(t('noResults', 'en'));
    const n = calls.length;
    await type('delta');
    await type('epsilon');
    await type('zeta');
    expect(calls.length).toBe(n);
  });

  describe('multi-token queries', () => {
    beforeEach(() => {
      manifest.shards.d = 'shard_d.json';
      shards['shard_c.json'] = {
        postings: { citta: [0, 1, 2, 3] },
        segments: [H(0), H(1), H(2), H(2, { snippet: 'dup2' })],
      };
      shards['shard_d.json'] = { postings: { dhamma: [0, 1], dhammo: [0] }, segments: [H(1), H(3)] };
    });

    it('returns only segments containing all tokens when any exist (AND), de-duplicating within a token', async () => {
      install();
      await mount();
      await vi.advanceTimersByTimeAsync(0);
      await type('citta dhamma');
      // c hits: segId 0,1,2,2(dup key) ; d hits: segId 1,3. Only segId 1 is in both; the duplicated key must count once.
      expect(items()).toEqual(['snip1']);
    });

    it('falls back to ranked partial matches when no segment has all tokens; ties keep first-seen order, higher count first', async () => {
      shards['shard_d.json'] = { postings: { dhamma: [0] }, segments: [H(9)] };
      install();
      await mount();
      await vi.advanceTimersByTimeAsync(0);
      await type('citta dhamma');
      expect(items()).toEqual(['snip0', 'snip1', 'snip2', 'snip9']);
    });

    it('same segId in different works/chunks are distinct keys; repeated tokens count once; chunk defaults to 0', async () => {
      shards['shard_c.json'] = {
        postings: { citta: [0, 1] },
        segments: [H(1, { workId: 'a', chunk: undefined }), H(1, { workId: 'b' })],
      };
      shards['shard_d.json'] = { postings: { dhamma: [0] }, segments: [H(1, { workId: 'a', chunk: 0 })] };
      install();
      await mount();
      await vi.advanceTimersByTimeAsync(0);
      await type('citta citta dhamma');
      expect(items()).toEqual(['snip1']);
      expect(results.querySelectorAll('.side-item')).toHaveLength(1);
      results.querySelector<HTMLElement>('.side-item')!.click();
      expect(onOpen.mock.calls[0]![0].workId).toBe('a');
    });

    it('only the first 6 unique tokens are used (7th ignored)', async () => {
      const segs = Array.from({ length: 100 }, (_, i) => H(i));
      shards['shard_c.json'] = {
        postings: { ca: Array.from({ length: 10 }, (_, i) => i), cg: [90] },
        segments: segs,
      };
      install();
      await mount();
      await vi.advanceTimersByTimeAsync(0);
      await type('ca ca cb cc cd ce cf cg');
      expect(items()).toHaveLength(10);
      expect(items()).not.toContain('snip90');
    });

    it('multi-token result is capped at 50', async () => {
      const segs = Array.from({ length: 80 }, (_, i) => H(i));
      shards['shard_c.json'] = { postings: { ca: Array.from({ length: 80 }, (_, i) => i), cb: Array.from({ length: 80 }, (_, i) => i) }, segments: segs };
      install();
      await mount();
      await vi.advanceTimersByTimeAsync(0);
      await type('ca cb');
      expect(items()).toHaveLength(50);
    });
  });

  it('stale responses are discarded: a slower earlier search never overwrites a newer one', async () => {
    shards['shard_c.json'] = { postings: { citta: [0] }, segments: [H(1, { snippet: 'OLD' })] };
    shards['shard_d.json'] = { postings: { dhamma: [0] }, segments: [H(2, { snippet: 'NEW' })] };
    manifest.shards.d = 'shard_d.json';
    install();
    await mount();
    await vi.advanceTimersByTimeAsync(0);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const orig = globalThis.fetch as any;
    globalThis.fetch = vi.fn(async (u: any) => {
      if (String(u).includes('shard_c')) await gate;
      return orig(u);
    }) as any;
    input.value = 'citta';
    input.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(250);
    input.value = 'dhamma';
    input.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(250);
    await vi.advanceTimersByTimeAsync(0);
    expect(items()).toEqual(['NEW']);
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(items()).toEqual(['NEW']);
  });

  it('a search started while the manifest is loading is dropped if a newer one starts (stale after manifest)', async () => {
    shards['shard_c.json'] = { postings: { citta: [0] }, segments: [H(1, { snippet: 'X' })] };
    install();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const orig = globalThis.fetch as any;
    globalThis.fetch = vi.fn(async (u: any) => {
      await gate;
      return orig(u);
    }) as any;
    await mount();
    input.value = 'citta';
    input.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(250); // run #2 starts, awaiting manifest; run #1 (init) also awaiting
    release();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(items()).toEqual(['X']);
    expect(results.textContent).not.toBe(t('typeToSearch', 'en'));
  });

  describe('languageChanged', () => {
    it('empty query: re-renders the hint in the new UI language (manifest available)', async () => {
      install();
      await mount();
      await vi.advanceTimersByTimeAsync(0);
      const { settings } = await import('../../src/state.js');
      settings.uiLang = 'pt';
      window.dispatchEvent(new Event('languageChanged'));
      expect(results.textContent).toBe(t('typeToSearch', 'pt'));
      settings.uiLang = 'en';
    });

    it('empty query without manifest: re-renders dictNotReady', async () => {
      install({ manifestStatus: 500 });
      await mount();
      await vi.advanceTimersByTimeAsync(0);
      const { settings } = await import('../../src/state.js');
      settings.uiLang = 'es';
      window.dispatchEvent(new Event('languageChanged'));
      expect(results.textContent).toBe(t('dictNotReady', 'es'));
      settings.uiLang = 'en';
    });

    it('non-empty query showing an empty/notice message re-runs the search; showing results does not', async () => {
      shards['shard_c.json'] = { postings: { citta: [0] }, segments: [H(1)] };
      install();
      await mount();
      await vi.advanceTimersByTimeAsync(0);
      const { settings } = await import('../../src/state.js');
      await type('cxyz');
      expect(results.textContent).toBe(t('noResults', 'en'));
      settings.uiLang = 'pt';
      window.dispatchEvent(new Event('languageChanged'));
      await vi.advanceTimersByTimeAsync(0);
      expect(results.textContent).toBe(t('noResults', 'pt'));

      await type('citta');
      expect(items()).toEqual(['snip1']);
      const html = results.innerHTML;
      window.dispatchEvent(new Event('languageChanged'));
      await vi.advanceTimersByTimeAsync(0);
      expect(results.innerHTML).toBe(html);
      settings.uiLang = 'en';
    });
  });
});
