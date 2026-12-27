/**
 * Rigorous unit tests for src/abhidhamma-srs/offline-store.ts.
 * Only I/O primitives are faked (IndexedDB, Cache API, OPFS, BroadcastChannel, fetch, matchMedia, Date.now);
 * every assertion checks stored keys/values, call arguments or returned state.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  APP_OFFLINE_CACHE_NAME,
  buildLocalStorageSnapshot,
  fetchDeckWithOfflineCache,
  hydrateOfflineVault,
  mergeSnapshots,
  parseProgressBackup,
  persistMnemonicOfflineVault,
  persistOfflineProgress,
  requestPersistentStorage,
  resetOfflineVault,
  serializeProgressBackup,
  VAULT_BROADCAST_CHANNEL,
  VAULT_CACHE_NAME,
  VAULT_IDB_NAME,
  VAULT_IDB_VERSION,
  VAULT_OPFS_FILENAME,
  VAULT_SNAPSHOT_PATH,
  type AnkiProgressSnapshot,
  type AnkiReviewLogEntry,
} from '../../src/abhidhamma-srs/offline-store.js';
import {
  createInitialAnkiCardState,
  DEFAULT_ANKI_CONFIG,
  saveAnkiCardStates,
  saveAnkiConfig,
  saveAnkiStats,
  saveMnemonicNote,
  STORAGE_MNEMONICS_KEY,
  STORAGE_STATES_KEY,
} from '../../src/abhidhamma-srs/scheduler.js';
import { MNEMONIC_STORAGE_KEY, type MnemonicProgressState } from '../../src/mnemonic-lab/engine.js';
import { IN_BROWSER } from '../setup/environment.js';
import type { AnkiCardState, AnkiConfig, AnkiStats } from '../../src/abhidhamma-srs/types.js';

const NOW = new Date(2026, 5, 15, 12, 0, 0).getTime();
const TODAY = '2026-06-15';
const DAY = 86_400_000;
const KEY_URL = `${location.origin}${VAULT_SNAPSHOT_PATH}`;

const stats = (over: Partial<AnkiStats> = {}): AnkiStats => ({
  totalReviewed: 0, reviewedToday: 0, correctToday: 0, newStudiedToday: 0, streak: 0, lastSessionDate: TODAY, ...over,
});
const cardState = (id: string, over: Partial<AnkiCardState> = {}): AnkiCardState => ({ ...createInitialAnkiCardState(id), ...over });
const logEntry = (id: string, timestamp: number, over: Partial<AnkiReviewLogEntry> = {}): AnkiReviewLogEntry => ({
  id, cardId: 'c', rating: 3, phaseBefore: 'learning', phaseAfter: 'review', intervalDays: 1, easeFactor: 2.5, timestamp, offline: false, ...over,
});
const lab = (over: Partial<MnemonicProgressState> = {}): MnemonicProgressState => ({
  level: 1, streak: 0, bestStreak: 0, totalCorrect: 0, totalAttempts: 0, masteredBinary: {}, masteredPeriodic: {}, ...over,
});
const snap = (over: Partial<AnkiProgressSnapshot> = {}): AnkiProgressSnapshot => ({
  schemaVersion: 1, updatedAt: 0, states: {}, stats: stats(), config: DEFAULT_ANKI_CONFIG, mnemonics: {}, reviewLogCount: 0, recentLog: [], ...over,
});

// ── fakes ───────────────────────────────────────────────────────────────────
interface IdbOpts { existing?: string[]; throwOpen?: boolean; failOpen?: boolean; throwTx?: boolean; txError?: boolean; txAbort?: boolean; countResult?: unknown }
function makeIdb(opts: IdbOpts = {}) {
  const stores: Record<string, Map<string, unknown>> = { snapshots: new Map(), review_log: new Map() };
  const rec = { opens: [] as unknown[][], createStore: [] as unknown[][], createIndex: [] as unknown[][], closes: 0, txModes: [] as string[] };
  const existing = opts.existing ?? ['snapshots', 'review_log'];
  const db = {
    objectStoreNames: { contains: (n: string) => existing.includes(n) },
    createObjectStore: (...a: unknown[]) => { rec.createStore.push(a); return { createIndex: (...b: unknown[]) => { rec.createIndex.push(b); } }; },
    close: () => { rec.closes++; },
    transaction: (_names: string[], mode: string) => {
      if (opts.throwTx) throw new Error('tx boom');
      rec.txModes.push(mode);
      const tx: any = { oncomplete: null, onerror: null, onabort: null };
      tx.objectStore = (name: string) => {
        const map = stores[name]!;
        return {
          get: (k: string) => ({ result: map.get(k) }),
          count: () => ({ result: 'countResult' in opts ? opts.countResult : map.size }),
          put: (v: any, k?: string) => { map.set(k ?? v.id, v); },
          clear: () => { map.clear(); },
        };
      };
      queueMicrotask(() => (opts.txError ? tx.onerror?.() : opts.txAbort ? tx.onabort?.() : tx.oncomplete?.()));
      return tx;
    },
  };
  const idb = {
    open: (...a: unknown[]) => {
      rec.opens.push(a);
      if (opts.throwOpen) throw new Error('open boom');
      const req: any = { result: null };
      queueMicrotask(() => {
        if (opts.failOpen) return req.onerror?.();
        req.result = db;
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  };
  return { idb, stores, rec };
}

function makeCaches() {
  const buckets = new Map<string, Map<string, any>>();
  const matchCalls: unknown[][] = [];
  const bucket = (n: string) => buckets.get(n) ?? buckets.set(n, new Map()).get(n)!;
  const caches = {
    open: vi.fn(async (n: string) => {
      const b = bucket(n);
      return { match: async (k: string) => b.get(k), put: async (k: string, r: any) => { b.set(k, r); }, delete: async (k: string) => b.delete(k) };
    }),
    match: vi.fn(async (k: string, o?: unknown) => {
      matchCalls.push([k, o]);
      for (const b of buckets.values()) if (b.has(k)) return b.get(k);
      return undefined;
    }),
  };
  return { caches, buckets, bucket, matchCalls };
}

function makeOpfs(opts: { failRoot?: boolean; failWrite?: boolean; failRemove?: boolean; persisted?: boolean; persist?: boolean } = {}) {
  const files = new Map<string, string>();
  const dir = {
    getFileHandle: async (name: string, o?: { create?: boolean }) => {
      if (!files.has(name) && !o?.create) throw new Error('NotFound');
      return {
        getFile: async () => ({ text: async () => files.get(name) ?? '' }),
        createWritable: async () => {
          if (opts.failWrite) throw new Error('nowrite');
          let buf = '';
          return { write: async (s: string) => { buf = s; }, close: async () => { files.set(name, buf); } };
        },
      };
    },
    removeEntry: async (name: string) => { if (opts.failRemove) throw new Error('rm'); files.delete(name); },
  };
  const storage = {
    persisted: vi.fn(async () => opts.persisted ?? false),
    persist: vi.fn(async () => opts.persist ?? true),
    getDirectory: vi.fn(async () => { if (opts.failRoot) throw new Error('nodir'); return dir; }),
  };
  return { files, storage };
}

class FakeBC {
  static instances: FakeBC[] = [];
  static throwOnNew = false;
  posted: unknown[] = [];
  closed = false;
  constructor(public name: string) { if (FakeBC.throwOnNew) throw new Error('bc'); FakeBC.instances.push(this); }
  postMessage(d: unknown) { this.posted.push(d); }
  close() { this.closed = true; }
  addEventListener() {}
}

const g = globalThis as any;
const orig = { idb: g.indexedDB, caches: g.caches, bc: g.BroadcastChannel, fetch: g.fetch };
const setStorage = (v: unknown) => Object.defineProperty(navigator, 'storage', { value: v, configurable: true, writable: true });

beforeEach(() => {
  localStorage.clear();
  FakeBC.instances = [];
  FakeBC.throwOnNew = false;
  g.indexedDB = undefined;
  g.caches = undefined;
  g.BroadcastChannel = FakeBC;
  setStorage(undefined);
});
afterEach(() => {
  g.indexedDB = orig.idb;
  g.caches = orig.caches;
  g.BroadcastChannel = orig.bc;
  g.fetch = orig.fetch;
  setStorage(undefined);
  delete (window as any).matchMedia;
  delete (navigator as any).standalone;
  delete (navigator as any).onLine;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('exported constants', () => {
  it('expose the documented vault identifiers', () => {
    expect(APP_OFFLINE_CACHE_NAME).toBe('abhidhamma-cache-v38');
    expect(VAULT_CACHE_NAME).toBe('abhidhamma-anki-vault-v1');
    expect(VAULT_SNAPSHOT_PATH).toBe('/_offline_vault/abhidhamma-anki-progress.json');
    expect(VAULT_OPFS_FILENAME).toBe('abhidhamma-anki-progress.json');
    expect(VAULT_IDB_NAME).toBe('abhidhamma-anki-vault');
    expect(VAULT_IDB_VERSION).toBe(1);
    expect(VAULT_BROADCAST_CHANNEL).toBe('abhidhamma-anki-vault-sync');
  });
});

describe('mergeSnapshots', () => {
  it('pickNewerCardState: newer lastReviewAt wins in either direction', () => {
    const a = snap({ states: { x: cardState('x', { lastReviewAt: 200, reps: 1 }) } });
    const b = snap({ states: { x: cardState('x', { lastReviewAt: 100, reps: 9 }) } });
    expect(mergeSnapshots(a, b).states.x!.reps).toBe(1);
    expect(mergeSnapshots(b, a).states.x!.reps).toBe(1);
  });
  it('equal lastReviewAt: more reps wins (either direction); equal reps: higher lapses wins, tie keeps first', () => {
    const mk = (reps: number, lapses: number, tag: number) => snap({ states: { x: cardState('x', { lastReviewAt: 5, reps, lapses, intervalDays: tag }) } });
    expect(mergeSnapshots(mk(4, 0, 1), mk(2, 9, 2)).states.x!.intervalDays).toBe(1);
    expect(mergeSnapshots(mk(2, 9, 1), mk(4, 0, 2)).states.x!.intervalDays).toBe(2);
    expect(mergeSnapshots(mk(3, 5, 1), mk(3, 2, 2)).states.x!.intervalDays).toBe(1);
    expect(mergeSnapshots(mk(3, 2, 1), mk(3, 5, 2)).states.x!.intervalDays).toBe(2);
    expect(mergeSnapshots(mk(3, 4, 1), mk(3, 4, 2)).states.x!.intervalDays).toBe(1); // tie -> a
  });
  it('unions disjoint card states from both sides', () => {
    const m = mergeSnapshots(snap({ states: { a: cardState('a') } }), snap({ states: { b: cardState('b') } }));
    expect(Object.keys(m.states).sort()).toEqual(['a', 'b']);
  });
  it('mnemonics: the more recently updated snapshot wins conflicts, others are unioned', () => {
    const a = snap({ updatedAt: 10, mnemonics: { k: 'A', onlyA: 'a' } });
    const b = snap({ updatedAt: 20, mnemonics: { k: 'B', onlyB: 'b' } });
    expect(mergeSnapshots(a, b).mnemonics).toEqual({ k: 'B', onlyA: 'a', onlyB: 'b' });
    expect(mergeSnapshots(b, a).mnemonics).toEqual({ k: 'B', onlyA: 'a', onlyB: 'b' });
    expect(mergeSnapshots(snap({ updatedAt: 5, mnemonics: { k: 'A' } }), snap({ updatedAt: 5, mnemonics: { k: 'B' } })).mnemonics.k).toBe('A'); // tie -> a
  });
  it('review log: deduped by id (b overrides), sorted by timestamp, truncated to the last 2000', () => {
    const a = snap({ recentLog: [logEntry('x', 30, { rating: 1 }), logEntry('y', 10)] });
    const b = snap({ recentLog: [logEntry('x', 30, { rating: 4 }), logEntry('z', 20)] });
    const m = mergeSnapshots(a, b);
    expect(m.recentLog.map((e) => e.id)).toEqual(['y', 'z', 'x']);
    expect(m.recentLog.find((e) => e.id === 'x')!.rating).toBe(4);
    const many = snap({ recentLog: Array.from({ length: 2105 }, (_, i) => logEntry(`e${i}`, i)) });
    const big = mergeSnapshots(many, snap());
    expect(big.recentLog).toHaveLength(2000);
    expect(big.recentLog[0]!.id).toBe('e105');
    expect(big.recentLog[1999]!.id).toBe('e2104');
    expect(big.reviewLogCount).toBe(2000);
  });
  it('stats: same day -> field-wise max; different days -> newer day record with max totalReviewed', () => {
    const sa = stats({ totalReviewed: 4, reviewedToday: 2, correctToday: 1, newStudiedToday: 1, streak: 2, lastSessionDate: '2026-01-01' });
    const sb = stats({ totalReviewed: 6, reviewedToday: 1, correctToday: 3, newStudiedToday: 0, streak: 5, lastSessionDate: '2026-01-01' });
    expect(mergeSnapshots(snap({ stats: sa }), snap({ stats: sb })).stats).toEqual({ totalReviewed: 6, reviewedToday: 2, correctToday: 3, newStudiedToday: 1, streak: 5, lastSessionDate: '2026-01-01' });
    const later = { ...sb, lastSessionDate: '2026-01-02', totalReviewed: 3 };
    expect(mergeSnapshots(snap({ stats: sa }), snap({ stats: later })).stats).toEqual({ ...later, totalReviewed: 4 });
    expect(mergeSnapshots(snap({ stats: later }), snap({ stats: sa })).stats).toEqual({ ...later, totalReviewed: 4 });
  });
  it('config: newer snapshot is primary; paceTargetMs falls back to the other side when primary is 0; else 0', () => {
    const cA: AnkiConfig = { ...DEFAULT_ANKI_CONFIG, newCardsPerDay: 3, paceTargetMs: 0 };
    const cB: AnkiConfig = { ...DEFAULT_ANKI_CONFIG, newCardsPerDay: 7, paceTargetMs: 999 };
    const m1 = mergeSnapshots(snap({ updatedAt: 20, config: cA }), snap({ updatedAt: 10, config: cB })).config;
    expect(m1.newCardsPerDay).toBe(3);
    expect(m1.paceTargetMs).toBe(999);
    const m2 = mergeSnapshots(snap({ updatedAt: 10, config: cA }), snap({ updatedAt: 20, config: cB })).config;
    expect(m2.newCardsPerDay).toBe(7);
    expect(m2.paceTargetMs).toBe(999);
    const m3 = mergeSnapshots(snap({ updatedAt: 20, config: { ...cB, paceTargetMs: 555 } }), snap({ updatedAt: 10, config: cB })).config;
    expect(m3.paceTargetMs).toBe(555);
    expect(mergeSnapshots(snap({ config: cA }), snap({ config: cA })).config.paceTargetMs).toBe(0);
  });
  it('updatedAt = max, reviewLogCount = max(counts, log length, totalReviewed), mnemonic lab merged', () => {
    const a = snap({ updatedAt: 7, reviewLogCount: 3, stats: stats({ totalReviewed: 11 }), mnemonicLab: lab({ totalAttempts: 2, totalCorrect: 1, masteredBinary: { 'citta:1': 1 } }) });
    const b = snap({ updatedAt: 9, reviewLogCount: 5, mnemonicLab: lab({ totalAttempts: 4, totalCorrect: 3, masteredBinary: { 'citta:1': 2, 'citta:2': 1 } }) });
    const m = mergeSnapshots(a, b);
    expect(m.updatedAt).toBe(9);
    expect(m.reviewLogCount).toBe(11);
    expect(m.schemaVersion).toBe(1);
    expect(m.mnemonicLab).toMatchObject({ totalAttempts: 4, totalCorrect: 3, masteredBinary: { 'citta:1': 2, 'citta:2': 1 } });
  });
});

describe('buildLocalStorageSnapshot', () => {
  it('is empty (updatedAt 0) when nothing is stored', () => {
    const s = buildLocalStorageSnapshot([], undefined, NOW);
    expect(s).toMatchObject({ schemaVersion: 1, updatedAt: 0, states: {}, mnemonics: {}, reviewLogCount: 0, recentLog: [] });
  });
  it('updatedAt = newest lastReviewAt among card states', () => {
    saveAnkiCardStates({ a: cardState('a', { lastReviewAt: 100 }), b: cardState('b', { lastReviewAt: 300 }), c: cardState('c', { lastReviewAt: 200 }) });
    expect(buildLocalStorageSnapshot([], undefined, NOW).updatedAt).toBe(300);
  });
  it('updatedAt = now when only stats or only lab progress exist', () => {
    saveAnkiStats(stats({ totalReviewed: 2 }));
    expect(buildLocalStorageSnapshot([], undefined, NOW).updatedAt).toBe(NOW);
    localStorage.clear();
    localStorage.setItem(MNEMONIC_STORAGE_KEY, JSON.stringify(lab({ totalAttempts: 3 })));
    expect(buildLocalStorageSnapshot([], undefined, NOW).updatedAt).toBe(NOW);
  });
  it('reviewLogCount = max(arg, log length, totalReviewed) and the log is truncated to 2000', () => {
    saveAnkiStats(stats({ totalReviewed: 8 }));
    expect(buildLocalStorageSnapshot([logEntry('a', 1)], 20, NOW).reviewLogCount).toBe(20);
    expect(buildLocalStorageSnapshot([logEntry('a', 1)], 2, NOW).reviewLogCount).toBe(8);
    const log = Array.from({ length: 2010 }, (_, i) => logEntry(`e${i}`, i));
    const s = buildLocalStorageSnapshot(log, undefined, NOW);
    expect(s.recentLog).toHaveLength(2000);
    expect(s.recentLog[0]!.id).toBe('e10');
    expect(s.reviewLogCount).toBe(2010); // counts the full input history, not the truncated tail
  });
  it('reads config and mnemonics from storage; default now is the real clock', () => {
    saveAnkiConfig({ ...DEFAULT_ANKI_CONFIG, newCardsPerDay: 4 });
    saveMnemonicNote('c1', 'hook');
    saveAnkiStats(stats({ totalReviewed: 1, lastSessionDate: new Date().toISOString() }));
    const s = buildLocalStorageSnapshot();
    expect(s.config.newCardsPerDay).toBe(4);
    expect(s.mnemonics).toEqual({ c1: 'hook' });
    expect(Math.abs(s.updatedAt - Date.now())).toBeLessThan(5000);
  });
});

describe('requestPersistentStorage', () => {
  it('false when navigator.storage is missing', async () => {
    expect(await requestPersistentStorage()).toBe(false);
  });
  it('true without calling persist() when already persisted', async () => {
    const o = makeOpfs({ persisted: true });
    setStorage(o.storage);
    expect(await requestPersistentStorage()).toBe(true);
    expect(o.storage.persist).not.toHaveBeenCalled();
  });
  it('returns the persist() result when not yet persisted (true and false)', async () => {
    const yes = makeOpfs({ persisted: false, persist: true });
    setStorage(yes.storage);
    expect(await requestPersistentStorage()).toBe(true);
    expect(yes.storage.persist).toHaveBeenCalledTimes(1);
    const no = makeOpfs({ persisted: false, persist: false });
    setStorage(no.storage);
    expect(await requestPersistentStorage()).toBe(false);
  });
  it('works when persisted() is absent, and is false when persist() is absent too', async () => {
    const persist = vi.fn(async () => true);
    setStorage({ persist });
    expect(await requestPersistentStorage()).toBe(true);
    expect(persist).toHaveBeenCalledTimes(1);
    setStorage({ persisted: async () => false });
    expect(await requestPersistentStorage()).toBe(false);
    setStorage({});
    expect(await requestPersistentStorage()).toBe(false);
  });
  it('false when the storage API throws', async () => {
    setStorage({ persisted: async () => { throw new Error('x'); } });
    expect(await requestPersistentStorage()).toBe(false);
  });
});

describe('hydrateOfflineVault — status & environment probes', () => {
  it('reports online/standalone/persistent/layers/deckCached for a fully available environment', async () => {
    const idb = makeIdb(); const c = makeCaches(); const o = makeOpfs({ persisted: true });
    g.indexedDB = idb.idb; g.caches = c.caches; setStorage(o.storage);
    c.bucket('x').set('./data/srs/abhidhamma_cards.json', new Response('{}'));
    (window as any).matchMedia = (q: string) => ({ matches: q === '(display-mode: standalone)' });
    const h = await hydrateOfflineVault(NOW);
    expect(h.status).toMatchObject({ online: true, standalone: true, persistent: true, hasIdb: true, hasCacheVault: true, hasOpfs: true, activeLayers: 4, deckCached: true, cachedAnswersCount: 0, lastSavedAt: 0, recoveredFrom: null });
    expect(c.matchCalls[0]).toEqual(['./data/srs/abhidhamma_cards.json', { ignoreSearch: true }]);
  });
  it('minimal environment: only localStorage layer, offline, not standalone, deck not cached', async () => {
    Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true });
    const h = await hydrateOfflineVault(NOW);
    expect(h.status).toMatchObject({ online: false, standalone: false, persistent: false, hasIdb: false, hasCacheVault: false, hasOpfs: false, activeLayers: 1, deckCached: false });
  });
  it('standalone via navigator.standalone === true; false when matchMedia throws', async () => {
    (navigator as any).standalone = true;
    expect((await hydrateOfflineVault(NOW)).status.standalone).toBe(true);
    delete (navigator as any).standalone;
    (window as any).matchMedia = () => { throw new Error('mm'); };
    expect((await hydrateOfflineVault(NOW)).status.standalone).toBe(false);
    (window as any).matchMedia = () => ({ matches: false });
    expect((await hydrateOfflineVault(NOW)).status.standalone).toBe(false);
  });
  it('online defaults to true when reading navigator.onLine throws', async () => {
    Object.defineProperty(navigator, 'onLine', { get: () => { throw new Error('x'); }, configurable: true });
    expect((await hydrateOfflineVault(NOW)).status.online).toBe(true);
  });
  it('online defaults to true when navigator does not exist at all', async () => {
    vi.stubGlobal('navigator', undefined);
    const h = await hydrateOfflineVault(NOW);
    vi.unstubAllGlobals();
    expect(h.status.online).toBe(true);
    expect(h.status.standalone).toBe(false);
  });
  it('deck cache probe: second (non-./) key is checked; a miss on both is false; a throwing cache is false', async () => {
    const c = makeCaches();
    g.caches = c.caches;
    expect((await hydrateOfflineVault(NOW)).status.deckCached).toBe(false);
    expect(c.matchCalls.map((x) => x[0]).filter((k) => String(k).includes('abhidhamma_cards'))).toEqual(['./data/srs/abhidhamma_cards.json', 'data/srs/abhidhamma_cards.json']);
    c.bucket('y').set('data/srs/abhidhamma_cards.json', new Response('{}'));
    expect((await hydrateOfflineVault(NOW)).status.deckCached).toBe(true);
    g.caches = { open: c.caches.open, match: async () => { throw new Error('m'); } };
    expect((await hydrateOfflineVault(NOW)).status.deckCached).toBe(false);
  });
});

describe('hydrateOfflineVault — reconciliation & self-healing', () => {
  const lsProgress = () => {
    saveAnkiCardStates({ a: cardState('a', { phase: 'review', reps: 2, lastReviewAt: 100 }) });
    saveAnkiStats(stats({ totalReviewed: 2 }));
  };
  it('nothing anywhere: recoveredFrom null and NOTHING is written to any layer', async () => {
    const idb = makeIdb(); const c = makeCaches(); const o = makeOpfs();
    g.indexedDB = idb.idb; g.caches = c.caches; setStorage(o.storage);
    const h = await hydrateOfflineVault(NOW);
    expect(h.status.recoveredFrom).toBeNull();
    expect(idb.stores.snapshots.size).toBe(0);
    expect(c.buckets.get(VAULT_CACHE_NAME)?.size ?? 0).toBe(0);
    expect(o.files.size).toBe(0);
  });
  it('only localStorage has data -> recoveredFrom localStorage and it is replicated to IDB, Cache (with headers) and OPFS', async () => {
    const idb = makeIdb(); const c = makeCaches(); const o = makeOpfs();
    g.indexedDB = idb.idb; g.caches = c.caches; setStorage(o.storage);
    lsProgress();
    const h = await hydrateOfflineVault(NOW);
    expect(h.status.recoveredFrom).toBe('localStorage');
    expect(h.status.lastSavedAt).toBe(100);
    expect(h.status.cachedAnswersCount).toBe(2);
    expect((idb.stores.snapshots.get('latest') as AnkiProgressSnapshot).states.a!.reps).toBe(2);
    const resp = c.buckets.get(VAULT_CACHE_NAME)!.get(KEY_URL) as Response;
    expect(resp.status).toBe(200);
    expect(resp.headers.get('Content-Type')).toBe('application/json; charset=utf-8');
    expect(resp.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
    expect(resp.headers.get('X-Abhidhamma-Vault-Updated')).toBe('100');
    expect(((await resp.json()) as AnkiProgressSnapshot).states.a!.reps).toBe(2);
    expect(JSON.parse(o.files.get(VAULT_OPFS_FILENAME)!).states.a.reps).toBe(2);
  });
  it('wiped localStorage is healed from IndexedDB alone (recoveredFrom indexedDB) including the review-log count', async () => {
    const idb = makeIdb({ countResult: 40 });
    g.indexedDB = idb.idb;
    idb.stores.snapshots.set('latest', snap({ updatedAt: 50, states: { z: cardState('z', { reps: 6 }) }, reviewLogCount: 10, stats: stats({ totalReviewed: 3 }) }));
    const h = await hydrateOfflineVault(NOW);
    expect(h.status.recoveredFrom).toBe('indexedDB');
    expect(h.snapshot.reviewLogCount).toBe(40); // max(raw 10, store count 40)
    expect(JSON.parse(localStorage.getItem(STORAGE_STATES_KEY)!).z.reps).toBe(6);
    expect(h.status.cachedAnswersCount).toBe(40);
  });
  it('keeps what the learner saves while the other layers are still being read', async () => {
    const c = makeCaches();
    g.caches = c.caches;
    c.bucket(VAULT_CACHE_NAME).set(KEY_URL, new Response(JSON.stringify(snap({ updatedAt: 5, mnemonics: { old: 'from the vault' } }))));
    const hydrating = hydrateOfflineVault(NOW);
    localStorage.setItem(STORAGE_MNEMONICS_KEY, JSON.stringify({ fresh: 'just written' }));
    const h = await hydrating;
    expect(h.snapshot.mnemonics).toEqual({ old: 'from the vault', fresh: 'just written' });
    expect(JSON.parse(localStorage.getItem(STORAGE_MNEMONICS_KEY)!)).toEqual({ old: 'from the vault', fresh: 'just written' });
  });
  it('recovers from the Cache API only (cacheAPI) and from OPFS only (opfs)', async () => {
    const c = makeCaches();
    g.caches = c.caches;
    c.bucket(VAULT_CACHE_NAME).set(KEY_URL, new Response(JSON.stringify(snap({ states: { q: cardState('q', { reps: 1 }) } }))));
    expect((await hydrateOfflineVault(NOW)).status.recoveredFrom).toBe('cacheAPI');
    localStorage.clear();
    g.caches = undefined;
    const o = makeOpfs();
    setStorage(o.storage);
    o.files.set(VAULT_OPFS_FILENAME, JSON.stringify(snap({ mnemonics: { m: 'note' } })));
    const h = await hydrateOfflineVault(NOW);
    expect(h.status.recoveredFrom).toBe('opfs');
    expect(JSON.parse(localStorage.getItem(STORAGE_MNEMONICS_KEY)!)).toEqual({ m: 'note' });
  });
  it('data only in the mnemonic lab counts as progress and is restored (lab-only snapshot)', async () => {
    const o = makeOpfs();
    setStorage(o.storage);
    o.files.set(VAULT_OPFS_FILENAME, JSON.stringify(snap({ mnemonicLab: lab({ totalAttempts: 5, totalCorrect: 4, masteredBinary: { 'citta:1': 2 } }) })));
    const h = await hydrateOfflineVault(NOW);
    expect(h.status.recoveredFrom).toBe('opfs');
    expect(JSON.parse(localStorage.getItem(MNEMONIC_STORAGE_KEY)!).totalAttempts).toBe(5);
    // a recent log alone is also "progress"
    localStorage.clear();
    o.files.set(VAULT_OPFS_FILENAME, JSON.stringify(snap({ recentLog: [logEntry('l', 1)] })));
    expect((await hydrateOfflineVault(NOW)).status.recoveredFrom).toBe('opfs');
    // a snapshot with nothing in it is ignored
    localStorage.clear();
    o.files.set(VAULT_OPFS_FILENAME, JSON.stringify(snap()));
    expect((await hydrateOfflineVault(NOW)).status.recoveredFrom).toBeNull();
  });
  it('several sources + local data -> "merged"; the newest card answer from any layer wins', async () => {
    const idb = makeIdb(); const o = makeOpfs();
    g.indexedDB = idb.idb; setStorage(o.storage);
    lsProgress(); // a: reps 2, lastReviewAt 100
    idb.stores.snapshots.set('latest', snap({ updatedAt: 500, states: { a: cardState('a', { phase: 'review', reps: 7, lastReviewAt: 500 }) } }));
    o.files.set(VAULT_OPFS_FILENAME, JSON.stringify(snap({ updatedAt: 300, states: { a: cardState('a', { reps: 4, lastReviewAt: 300 }), b: cardState('b', { reps: 1 }) } })));
    const h = await hydrateOfflineVault(NOW);
    expect(h.status.recoveredFrom).toBe('merged');
    expect(h.snapshot.states.a!.reps).toBe(7);
    expect(Object.keys(h.snapshot.states).sort()).toEqual(['a', 'b']);
    expect((idb.stores.snapshots.get('latest') as AnkiProgressSnapshot).states.a!.reps).toBe(7);
  });
  it('several remote sources without local data -> recoveredFrom is the first source name', async () => {
    const idb = makeIdb(); const o = makeOpfs();
    g.indexedDB = idb.idb; setStorage(o.storage);
    idb.stores.snapshots.set('latest', snap({ states: { a: cardState('a', { reps: 1 }) } }));
    o.files.set(VAULT_OPFS_FILENAME, JSON.stringify(snap({ states: { b: cardState('b', { reps: 1 }) } })));
    const h = await hydrateOfflineVault(NOW);
    expect(h.status.recoveredFrom).toBe('indexedDB');
    expect(Object.keys(h.snapshot.states).sort()).toEqual(['a', 'b']);
  });
  it('quota errors while writing mnemonics back to localStorage do not abort healing of the other layers', async () => {
    const o = makeOpfs();
    setStorage(o.storage);
    o.files.set(VAULT_OPFS_FILENAME, JSON.stringify(snap({ mnemonics: { m: 'x' }, states: { a: cardState('a', { reps: 1 }) } })));
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    const h = await hydrateOfflineVault(NOW);
    vi.restoreAllMocks();
    expect(h.snapshot.states.a!.reps).toBe(1);
    expect(localStorage.getItem(STORAGE_MNEMONICS_KEY)).toBeNull();
    expect(JSON.parse(o.files.get(VAULT_OPFS_FILENAME)!).mnemonics).toEqual({ m: 'x' });
  });
});

describe('IndexedDB layer', () => {
  it('opens the named DB with its version and creates both stores + indexes on upgrade', async () => {
    const idb = makeIdb({ existing: [] });
    g.indexedDB = idb.idb;
    await hydrateOfflineVault(NOW);
    expect(idb.rec.opens[0]).toEqual([VAULT_IDB_NAME, VAULT_IDB_VERSION]);
    expect(idb.rec.createStore).toEqual([['snapshots'], ['review_log', { keyPath: 'id' }]]);
    expect(idb.rec.createIndex).toEqual([['cardId', 'cardId', { unique: false }], ['timestamp', 'timestamp', { unique: false }]]);
  });
  it('upgrade creates only the missing store', async () => {
    const idb = makeIdb({ existing: ['snapshots'] });
    g.indexedDB = idb.idb;
    await hydrateOfflineVault(NOW);
    expect(idb.rec.createStore).toEqual([['review_log', { keyPath: 'id' }]]);
    const idb2 = makeIdb({ existing: ['review_log'] });
    g.indexedDB = idb2.idb;
    await hydrateOfflineVault(NOW);
    expect(idb2.rec.createStore).toEqual([['snapshots']]);
  });
  it('open error and synchronous open exceptions -> hasIdb false, activeLayers 1', async () => {
    g.indexedDB = makeIdb({ failOpen: true }).idb;
    expect((await hydrateOfflineVault(NOW)).status).toMatchObject({ hasIdb: false, activeLayers: 1 });
    g.indexedDB = makeIdb({ throwOpen: true }).idb;
    expect((await hydrateOfflineVault(NOW)).status).toMatchObject({ hasIdb: false, activeLayers: 1 });
  });
  it('read: transaction throwing -> hasIdb false and the DB is closed; tx error -> hasIdb true, no snapshot', async () => {
    const t = makeIdb({ throwTx: true });
    g.indexedDB = t.idb;
    expect((await hydrateOfflineVault(NOW)).status.hasIdb).toBe(false);
    expect(t.rec.closes).toBeGreaterThan(0);
    for (const opts of [{ txError: true }, { txAbort: true }]) {
      const e = makeIdb(opts);
      g.indexedDB = e.idb;
      e.stores.snapshots.set('latest', snap({ states: { a: cardState('a') } }));
      const h = await hydrateOfflineVault(NOW);
      expect(h.status).toMatchObject({ hasIdb: true, recoveredFrom: null });
      expect(e.rec.closes).toBeGreaterThan(0);
    }
  });
  it('read: snapshots with another schemaVersion are ignored; a non-numeric count is treated as 0', async () => {
    const a = makeIdb();
    g.indexedDB = a.idb;
    a.stores.snapshots.set('latest', { ...snap({ states: { a: cardState('a') } }), schemaVersion: 2 });
    expect(await hydrateOfflineVault(NOW).then((h) => h.status)).toMatchObject({ hasIdb: true, recoveredFrom: null });
    const b = makeIdb({ countResult: 'n/a' });
    g.indexedDB = b.idb;
    b.stores.snapshots.set('latest', snap({ stats: stats({ totalReviewed: 1 }), reviewLogCount: 6 }));
    expect((await hydrateOfflineVault(NOW)).snapshot.reviewLogCount).toBe(6);
  });
  it('persistOfflineProgress writes the snapshot under "latest" and the log entry into review_log keyed by id', async () => {
    const idb = makeIdb();
    g.indexedDB = idb.idb;
    const entry = logEntry('log-9', NOW, { cardId: 'a' });
    const s = await persistOfflineProgress({ a: cardState('a', { reps: 1 }) }, stats({ totalReviewed: 1 }), DEFAULT_ANKI_CONFIG, {}, [], entry, NOW);
    expect(idb.rec.txModes).toEqual(['readwrite']);
    expect(idb.stores.snapshots.get('latest')).toEqual(s);
    expect(idb.stores.review_log.get('log-9')).toEqual(entry);
    expect(idb.rec.closes).toBe(1);
    // without a log entry review_log is untouched
    await persistOfflineProgress({}, stats(), DEFAULT_ANKI_CONFIG, {}, [], undefined, NOW);
    expect(idb.stores.review_log.size).toBe(1);
  });
  it('write failures (tx throws / tx error / disk full) do not corrupt other layers and close the DB', async () => {
    const o = makeOpfs();
    setStorage(o.storage);
    for (const opts of [{ throwTx: true }, { txError: true }, { txAbort: true }]) {
      const idb = makeIdb(opts);
      g.indexedDB = idb.idb;
      const s = await persistOfflineProgress({ a: cardState('a') }, stats(), DEFAULT_ANKI_CONFIG, {}, [], undefined, NOW);
      expect(idb.stores.snapshots.size).toBe('throwTx' in opts ? 0 : 1); // a failing tx fires after put in the fake; throwTx never reaches put
      expect(idb.rec.closes).toBe(1);
      expect(JSON.parse(o.files.get(VAULT_OPFS_FILENAME)!).updatedAt).toBe(s.updatedAt);
    }
  });
  it('resetOfflineVault clears both stores; tx failure variants still resolve and close the DB', async () => {
    const idb = makeIdb();
    g.indexedDB = idb.idb;
    idb.stores.snapshots.set('latest', snap());
    idb.stores.review_log.set('x', logEntry('x', 1));
    await resetOfflineVault();
    expect(idb.stores.snapshots.size + idb.stores.review_log.size).toBe(0);
    for (const opts of [{ throwTx: true }, { txError: true }, { txAbort: true }]) {
      const f = makeIdb(opts);
      g.indexedDB = f.idb;
      await resetOfflineVault();
      expect(f.rec.closes).toBe(1);
    }
    g.indexedDB = makeIdb({ failOpen: true }).idb;
    await resetOfflineVault(); // no DB -> returns quietly
  });
});

describe('Cache Storage vault layer', () => {
  it('stored under the origin-based key; a miss reports hasCache true with no snapshot', async () => {
    const c = makeCaches();
    g.caches = c.caches;
    const h = await hydrateOfflineVault(NOW);
    expect(h.status).toMatchObject({ hasCacheVault: true, recoveredFrom: null });
    expect(c.caches.open).toHaveBeenCalledWith(VAULT_CACHE_NAME);
  });
  it('ignores a cached snapshot with the wrong schemaVersion; open() failure -> hasCacheVault false', async () => {
    const c = makeCaches();
    g.caches = c.caches;
    c.bucket(VAULT_CACHE_NAME).set(KEY_URL, new Response(JSON.stringify({ ...snap({ states: { a: cardState('a') } }), schemaVersion: 3 })));
    expect((await hydrateOfflineVault(NOW)).status).toMatchObject({ hasCacheVault: true, recoveredFrom: null });
    c.bucket(VAULT_CACHE_NAME).set(KEY_URL, new Response('null'));
    expect((await hydrateOfflineVault(NOW)).status.hasCacheVault).toBe(true);
    g.caches = { open: async () => { throw new Error('no'); }, match: async () => undefined };
    expect((await hydrateOfflineVault(NOW)).status.hasCacheVault).toBe(false);
  });
  it('write is skipped when Response is unavailable and swallowed when put() fails', async () => {
    const c = makeCaches();
    g.caches = c.caches;
    vi.stubGlobal('Response', undefined);
    await persistOfflineProgress({}, stats(), DEFAULT_ANKI_CONFIG, {}, [], undefined, NOW);
    expect(c.buckets.get(VAULT_CACHE_NAME)?.size ?? 0).toBe(0);
    vi.unstubAllGlobals();
    g.caches = { open: async () => ({ put: async () => { throw new Error('full'); }, match: async () => undefined, delete: async () => true }), match: async () => undefined };
    const s = await persistOfflineProgress({}, stats(), DEFAULT_ANKI_CONFIG, {}, [], undefined, NOW);
    expect(s.updatedAt).toBe(NOW);
  });
  it('reset deletes only the vault entry; a throwing cache is ignored', async () => {
    const c = makeCaches();
    g.caches = c.caches;
    c.bucket(VAULT_CACHE_NAME).set(KEY_URL, new Response('{}'));
    c.bucket(VAULT_CACHE_NAME).set('other', new Response('{}'));
    await resetOfflineVault();
    expect([...c.bucket(VAULT_CACHE_NAME).keys()]).toEqual(['other']);
    g.caches = { open: async () => { throw new Error('x'); } };
    await resetOfflineVault();
  });
  // A real browser does not let anyone replace `window`.
  it.skipIf(IN_BROWSER)('snapshot key falls back to location.href when origin is "null" and to the bare path when URL building fails', async () => {
    const fakeWin = (loc: unknown) => { const w = Object.create(window); Object.defineProperty(w, 'location', { get: () => loc }); return w; };
    const keyFor = async (loc: unknown) => {
      const c = makeCaches();
      g.caches = c.caches;
      vi.stubGlobal('window', fakeWin(loc));
      await persistOfflineProgress({}, stats(), DEFAULT_ANKI_CONFIG, {}, [], undefined, NOW);
      vi.unstubAllGlobals();
      return [...c.bucket(VAULT_CACHE_NAME).keys()];
    };
    expect(await keyFor({ origin: 'https://site.test', href: 'https://site.test/a/b' })).toEqual([`https://site.test${VAULT_SNAPSHOT_PATH}`]);
    expect(await keyFor({ origin: 'null', href: 'file:///tmp/site/index.html' })).toEqual([`file://${VAULT_SNAPSHOT_PATH}`]);
    expect(await keyFor(undefined)).toEqual([VAULT_SNAPSHOT_PATH]);
    expect(await keyFor({ origin: 'null', href: 'not a url' })).toEqual([VAULT_SNAPSHOT_PATH]);
  });
});

describe('OPFS layer', () => {
  it('getDirectory failing -> hasOpfs false; missing file -> hasOpfs true with no snapshot', async () => {
    setStorage(makeOpfs({ failRoot: true }).storage);
    expect((await hydrateOfflineVault(NOW)).status).toMatchObject({ hasOpfs: false, activeLayers: 1 });
    setStorage({ persisted: async () => false });
    expect((await hydrateOfflineVault(NOW)).status.hasOpfs).toBe(false); // no getDirectory
    setStorage(makeOpfs().storage);
    expect((await hydrateOfflineVault(NOW)).status).toMatchObject({ hasOpfs: true, recoveredFrom: null });
  });
  it('wrong schemaVersion or corrupt JSON in the file are ignored', async () => {
    const o = makeOpfs();
    setStorage(o.storage);
    o.files.set(VAULT_OPFS_FILENAME, JSON.stringify({ ...snap({ states: { a: cardState('a') } }), schemaVersion: 9 }));
    expect((await hydrateOfflineVault(NOW)).status).toMatchObject({ hasOpfs: true, recoveredFrom: null });
    o.files.set(VAULT_OPFS_FILENAME, '{corrupt');
    expect((await hydrateOfflineVault(NOW)).status).toMatchObject({ hasOpfs: true, recoveredFrom: null });
    o.files.set(VAULT_OPFS_FILENAME, 'null');
    expect((await hydrateOfflineVault(NOW)).status.recoveredFrom).toBeNull();
  });
  it('failing writes are swallowed (file stays absent); reset removes the file and tolerates removal errors', async () => {
    const bad = makeOpfs({ failWrite: true });
    setStorage(bad.storage);
    await persistOfflineProgress({}, stats(), DEFAULT_ANKI_CONFIG, {}, [], undefined, NOW);
    expect(bad.files.size).toBe(0);
    const ok = makeOpfs();
    setStorage(ok.storage);
    await persistOfflineProgress({}, stats(), DEFAULT_ANKI_CONFIG, {}, [], undefined, NOW);
    expect(ok.files.has(VAULT_OPFS_FILENAME)).toBe(true);
    await resetOfflineVault();
    expect(ok.files.size).toBe(0);
    setStorage(makeOpfs({ failRemove: true }).storage);
    await resetOfflineVault();
    setStorage(makeOpfs({ failRoot: true }).storage);
    await resetOfflineVault();
  });
});

describe('persistOfflineProgress', () => {
  it('returns the snapshot, writes every localStorage key, and broadcasts "vault-updated"', async () => {
    const states = { a: cardState('a', { reps: 2 }) };
    const s = await persistOfflineProgress(states, stats({ totalReviewed: 4 }), { ...DEFAULT_ANKI_CONFIG, newCardsPerDay: 5 }, { a: 'n' }, [logEntry('o', 1)], logEntry('p', 2), NOW);
    expect(s).toMatchObject({ schemaVersion: 1, updatedAt: NOW, reviewLogCount: 4, mnemonics: { a: 'n' } });
    expect(s.recentLog.map((e) => e.id)).toEqual(['o', 'p']);
    expect(JSON.parse(localStorage.getItem(STORAGE_STATES_KEY)!).a.reps).toBe(2);
    expect(JSON.parse(localStorage.getItem(STORAGE_MNEMONICS_KEY)!)).toEqual({ a: 'n' });
    expect(JSON.parse(localStorage.getItem('atp.abhidhamma.anki.config.v1')!).newCardsPerDay).toBe(5);
    expect(JSON.parse(localStorage.getItem('atp.abhidhamma.anki.stats.v1')!).totalReviewed).toBe(4);
    expect(FakeBC.instances).toHaveLength(1);
    expect(FakeBC.instances[0]!.name).toBe(VAULT_BROADCAST_CHANNEL);
    expect(FakeBC.instances[0]!.posted).toEqual([{ type: 'vault-updated', updatedAt: NOW }]);
    expect(FakeBC.instances[0]!.closed).toBe(true);
  });
  it('without a new entry the log is only truncated; with >2000 entries the oldest are dropped', async () => {
    const log = Array.from({ length: 2000 }, (_, i) => logEntry(`e${i}`, i));
    const noNew = await persistOfflineProgress({}, stats(), DEFAULT_ANKI_CONFIG, {}, [...log, logEntry('x', 5000)], undefined, NOW);
    expect(noNew.recentLog).toHaveLength(2000);
    expect(noNew.recentLog[0]!.id).toBe('e1');
    const withNew = await persistOfflineProgress({}, stats(), DEFAULT_ANKI_CONFIG, {}, log, logEntry('n', 9000), NOW);
    expect(withNew.recentLog).toHaveLength(2000);
    expect(withNew.recentLog[1999]!.id).toBe('n');
    expect(withNew.recentLog[0]!.id).toBe('e1');
    expect(withNew.reviewLogCount).toBe(2000);
  });
  it('mnemonic lab progress stored locally is embedded in the snapshot and re-saved', async () => {
    localStorage.setItem(MNEMONIC_STORAGE_KEY, JSON.stringify(lab({ totalAttempts: 3, masteredBinary: { 'citta:1': 1 } })));
    const s = await persistOfflineProgress({}, stats(), DEFAULT_ANKI_CONFIG, {}, [], undefined, NOW);
    expect(s.mnemonicLab).toMatchObject({ totalAttempts: 3, masteredBinary: { 'citta:1': 1 } });
  });
  it('default nowMs is the real clock; missing or throwing BroadcastChannel is tolerated', async () => {
    const before = Date.now();
    const s = await persistOfflineProgress({}, stats(), DEFAULT_ANKI_CONFIG, {}, []);
    expect(s.updatedAt).toBeGreaterThanOrEqual(before);
    FakeBC.instances = [];
    g.BroadcastChannel = undefined;
    await persistOfflineProgress({}, stats(), DEFAULT_ANKI_CONFIG, {}, []);
    expect(FakeBC.instances).toHaveLength(0);
    g.BroadcastChannel = FakeBC;
    FakeBC.throwOnNew = true;
    const t = await persistOfflineProgress({ a: cardState('a') }, stats(), DEFAULT_ANKI_CONFIG, {}, [], undefined, NOW);
    expect(t.updatedAt).toBe(NOW);
    expect(JSON.parse(localStorage.getItem(STORAGE_STATES_KEY)!).a.id).toBe('a');
  });
});

describe('fetchDeckWithOfflineCache', () => {
  const okResponse = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
  it('network success returns JSON and mirrors a clone into the app cache under the same URL (default URL too)', async () => {
    const c = makeCaches();
    g.caches = c.caches;
    g.fetch = vi.fn(async () => okResponse({ v: 1 }));
    expect(await fetchDeckWithOfflineCache('data/x.json')).toEqual({ v: 1 });
    expect(g.fetch).toHaveBeenCalledWith('data/x.json');
    expect(c.caches.open).toHaveBeenCalledWith(APP_OFFLINE_CACHE_NAME);
    expect(await (c.bucket(APP_OFFLINE_CACHE_NAME).get('data/x.json') as Response).json()).toEqual({ v: 1 });
    g.fetch = vi.fn(async () => okResponse({ v: 2 }));
    await fetchDeckWithOfflineCache();
    expect(g.fetch).toHaveBeenCalledWith('data/srs/abhidhamma_cards.json');
  });
  it('network success without Cache API / without clone() returns data and caches nothing', async () => {
    g.fetch = vi.fn(async () => okResponse({ v: 3 }));
    expect(await fetchDeckWithOfflineCache('u')).toEqual({ v: 3 });
    const c = makeCaches();
    g.caches = c.caches;
    g.fetch = vi.fn(async () => ({ ok: true, json: async () => ({ v: 4 }) }));
    expect(await fetchDeckWithOfflineCache('u')).toEqual({ v: 4 });
    expect(c.caches.open).not.toHaveBeenCalled();
  });
  it('cache write failures are ignored', async () => {
    g.caches = { open: async () => { throw new Error('q'); }, match: async () => undefined };
    g.fetch = vi.fn(async () => okResponse({ v: 5 }));
    expect(await fetchDeckWithOfflineCache('u')).toEqual({ v: 5 });
  });
  it('offline (fetch rejects) or HTTP error falls back to cache: exact URL first, then ./URL', async () => {
    const c = makeCaches();
    g.caches = c.caches;
    c.bucket('s').set('./data/d.json', okResponse({ from: 'dot' }));
    g.fetch = vi.fn(async () => { throw new Error('offline'); });
    expect(await fetchDeckWithOfflineCache('data/d.json')).toEqual({ from: 'dot' });
    expect(c.matchCalls.map((x) => x[0])).toEqual(['data/d.json', './data/d.json']);
    expect(c.matchCalls[0]![1]).toEqual({ ignoreSearch: true });
    c.bucket('s').set('data/d.json', okResponse({ from: 'exact' }));
    g.fetch = vi.fn(async () => new Response('x', { status: 503 }));
    expect(await fetchDeckWithOfflineCache('data/d.json')).toEqual({ from: 'exact' });
  });
  it('throws a descriptive error when neither network nor cache can serve it (no cache, miss, !ok, throwing match)', async () => {
    g.fetch = vi.fn(async () => { throw new Error('offline'); });
    const msg = 'Failed to load data/m.json (online and offline cache unavailable)';
    await expect(fetchDeckWithOfflineCache('data/m.json')).rejects.toThrow(msg);
    const c = makeCaches();
    g.caches = c.caches;
    await expect(fetchDeckWithOfflineCache('data/m.json')).rejects.toThrow(msg);
    c.bucket('s').set('data/m.json', new Response('x', { status: 500 }));
    await expect(fetchDeckWithOfflineCache('data/m.json')).rejects.toThrow(msg);
    g.caches = { match: async () => { throw new Error('m'); }, open: c.caches.open };
    await expect(fetchDeckWithOfflineCache('data/m.json')).rejects.toThrow(msg);
  });
});

describe('parseProgressBackup / serializeProgressBackup', () => {
  it('rejects non-objects and wrong schema versions', () => {
    for (const raw of ['null', '5', '{}', '{"schemaVersion":2}', '"x"']) {
      expect(() => parseProgressBackup(raw)).toThrow('Invalid Abhidhamma SRS backup format');
    }
    expect(() => parseProgressBackup('{bad')).toThrow();
  });
  it('rejects missing / non-object states', () => {
    expect(() => parseProgressBackup('{"schemaVersion":1}')).toThrow('Missing card states in backup');
    expect(() => parseProgressBackup('{"schemaVersion":1,"states":5}')).toThrow('Missing card states in backup');
    expect(() => parseProgressBackup('{"schemaVersion":1,"states":null}')).toThrow('Missing card states in backup');
  });
  it('accepts a full backup, keeping fields, normalizing config/lab and truncating the log', () => {
    const log = Array.from({ length: 2003 }, (_, i) => logEntry(`e${i}`, i));
    const p = parseProgressBackup(JSON.stringify({
      schemaVersion: 1, updatedAt: 123, states: { a: cardState('a') }, stats: stats({ totalReviewed: 9 }),
      config: { newCardsPerDay: 99 }, mnemonics: { a: 'm' }, mnemonicLab: { level: 3, totalAttempts: 2 }, reviewLogCount: 77, recentLog: log,
    }));
    expect(p.updatedAt).toBe(123);
    expect(p.stats.totalReviewed).toBe(9);
    expect(p.config.newCardsPerDay).toBe(12);
    expect(p.mnemonics).toEqual({ a: 'm' });
    expect(p.mnemonicLab).toMatchObject({ level: 3, totalAttempts: 2, streak: 0 });
    expect(p.reviewLogCount).toBe(77);
    expect(p.recentLog).toHaveLength(2000);
    expect(p.recentLog[0]!.id).toBe('e3');
  });
  it('fills defaults for a minimal backup: now, stored stats, default config, {}, undefined lab, key count, []', () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    saveAnkiStats(stats({ totalReviewed: 4 }));
    const p = parseProgressBackup('{"schemaVersion":1,"states":{"a":{},"b":{}},"mnemonics":null,"mnemonicLab":null,"recentLog":"x","updatedAt":"y","reviewLogCount":"z"}');
    expect(p.updatedAt).toBe(NOW);
    expect(p.stats.totalReviewed).toBe(4);
    expect(p.config).toEqual(DEFAULT_ANKI_CONFIG);
    expect(p.mnemonics).toEqual({});
    expect(p.mnemonicLab).toBeUndefined();
    expect(p.reviewLogCount).toBe(2);
    expect(p.recentLog).toEqual([]);
  });
  it('serializeProgressBackup is pretty JSON (2 spaces) and round-trips through parseProgressBackup', () => {
    const s = snap({ updatedAt: 5, states: { a: cardState('a') }, reviewLogCount: 1 });
    expect(serializeProgressBackup(s)).toBe(JSON.stringify(s, null, 2));
    expect(serializeProgressBackup(s)).toContain('\n  "schemaVersion": 1');
    expect(parseProgressBackup(serializeProgressBackup(s)).states.a).toEqual(cardState('a'));
  });
});

describe('persistMnemonicOfflineVault', () => {
  it('saves the lab state locally, merges Anki data of every layer and writes all layers; returns true', async () => {
    const idb = makeIdb(); const c = makeCaches(); const o = makeOpfs();
    g.indexedDB = idb.idb; g.caches = c.caches; setStorage(o.storage);
    saveAnkiCardStates({ a: cardState('a', { phase: 'review', reps: 2, lastReviewAt: 100 }) });
    idb.stores.snapshots.set('latest', snap({ updatedAt: 400, states: { b: cardState('b', { reps: 1, lastReviewAt: 400 }) } }));
    o.files.set(VAULT_OPFS_FILENAME, JSON.stringify(snap({ states: { c: cardState('c', { reps: 1 }) } })));
    const labState = lab({ level: 2, streak: 4, bestStreak: 6, totalCorrect: 10, totalAttempts: 12, masteredBinary: { 'citta:1': 2 } });
    const before = Date.now();
    expect(await persistMnemonicOfflineVault(labState)).toBe(true);
    expect(JSON.parse(localStorage.getItem(MNEMONIC_STORAGE_KEY)!)).toMatchObject({ level: 2, totalAttempts: 12 });
    const stored = idb.stores.snapshots.get('latest') as AnkiProgressSnapshot;
    expect(Object.keys(stored.states).sort()).toEqual(['a', 'b', 'c']);
    expect(stored.mnemonicLab).toEqual(labState);
    expect(stored.updatedAt).toBeGreaterThanOrEqual(before);
    expect(JSON.parse(o.files.get(VAULT_OPFS_FILENAME)!).mnemonicLab.level).toBe(2);
    expect(c.buckets.get(VAULT_CACHE_NAME)!.size).toBe(1);
    expect(FakeBC.instances[0]!.posted[0]).toMatchObject({ type: 'vault-updated' });
  });
  it('works with no remote layers at all', async () => {
    expect(await persistMnemonicOfflineVault(lab({ totalAttempts: 1 }))).toBe(true);
    expect(JSON.parse(localStorage.getItem(MNEMONIC_STORAGE_KEY)!).totalAttempts).toBe(1);
  });
  it('returns false when something throws unexpectedly', async () => {
    vi.spyOn(Date, 'now').mockImplementation(() => { throw new Error('clock'); });
    expect(await persistMnemonicOfflineVault(lab())).toBe(false);
  });
});
