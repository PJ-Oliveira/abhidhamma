import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { t } from '../../src/i18n.js';
import { APP_OFFLINE_CACHE_NAME, VAULT_CACHE_NAME } from '../../src/abhidhamma-srs/offline-store.js';
import { IN_BROWSER } from '../setup/environment.js';
import { bootApp, disposeBoot, indexHtml, dossierHtml, json, chunk, $, $$, waitUntil, setWidth, openWorkByTree, COMM_CHUNK } from './cov-shell-helpers.js';

let warn: ReturnType<typeof vi.spyOn>;
let error: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  error = vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  disposeBoot();
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete (navigator as any).serviceWorker;
  delete (window as any).caches;
  history.replaceState(null, '', '/');
  setWidth(1024);
});

const logged = (spy: any) => JSON.stringify(spy.mock.calls);
const settingsStored = () => JSON.parse(localStorage.getItem('atp.settings.v1') ?? 'null');
const dossierPassageCount = () =>
  new DOMParser().parseFromString(dossierHtml, 'text/html').querySelectorAll('.dossier-passage-card[data-passage-num]').length;

describe('app.ts init', () => {
  it('renders welcome, tree, empty history/bookmarks when there is no hash', async () => {
    const h = await bootApp();
    expect($('#content .welcome-text').textContent).toBe(t('welcomeBody', 'en'));
    expect($<HTMLImageElement>('#content .welcome-logo').getAttribute('src')).toBe('img/logo.png');
    expect($('#breadcrumb').textContent).toBe('');
    expect($$('#tree .group-title').map((e) => e.textContent)).toEqual([
      'Abhidhamma Piṭaka',
      'Other Abhidhamma Texts',
      'Visuddhimagga',
      'Contemporary Commentaries',
      'Thematic Dossiers',
    ]);
    expect($('#history-list').textContent).toBe(t('emptyHistory', 'en'));
    expect($('#bookmark-list').textContent).toBe(t('emptyBookmarks', 'en'));
    expect(h.calls.filter((c) => c.includes('data/works/'))).toEqual([]);
    expect(document.documentElement.lang).toBe('en');
    // prev/next on the welcome screen do nothing
    $('#prev-chunk').click();
    $('#next-chunk').click();
    expect(h.calls.filter((c) => c.includes('data/works/'))).toEqual([]);
    expect($('#content .welcome')).not.toBeNull();
  });

  // Listens to a rejection through Node's process.
  it.skipIf(IN_BROWSER)('missing mandatory DOM element rejects init with a clear message', async () => {
    const saved = process.listeners('unhandledRejection');
    process.removeAllListeners('unhandledRejection');
    const got: any[] = [];
    const mine = (r: any) => got.push(r);
    process.on('unhandledRejection', mine);
    try {
      await bootApp({
        html: indexHtml.replace('id="content"', 'id="no-content"'),
        router: () => new Response('x', { status: 500 }),
        skipWait: true,
      });
      await vi.waitFor(() => expect(got).toHaveLength(1), { timeout: 3000 });
      expect(got[0]).toBeInstanceOf(Error);
      expect(got[0].message).toBe('Elemento #content não encontrado no DOM.');
    } finally {
      process.off('unhandledRejection', mine);
      saved.forEach((l) => process.on('unhandledRejection', l as any));
    }
  });

  it.each([
    ['HTTP error', () => new Response('x', { status: 500 })],
    ['invalid JSON', () => new Response('<html>', { status: 200 })],
  ])('manifest failure (%s) says that loading failed and renders no tree', async (_n, resp) => {
    await bootApp({ router: (u) => (u.endsWith('data/manifest.json') ? (resp() as Response) : undefined), skipWait: true });
    await waitUntil(() => expect($('#content').textContent).toBe(t('loadFailed', 'en')));
    expect(document.querySelector('#tree ul')).toBeNull();
    expect(logged(error)).toContain('manifest.json');
  });

  it('syncs a legacy uiLang to translationLang, persists it, sets html lang, --font-scale and the language select', async () => {
    await bootApp({ storage: { 'atp.settings.v1': JSON.stringify({ translationLang: 'pt', uiLang: 'en', fontSize: 28 }) } });
    expect(settingsStored()).toMatchObject({ translationLang: 'pt', uiLang: 'pt' });
    expect(document.documentElement.lang).toBe('pt');
    expect(document.documentElement.style.getPropertyValue('--font-scale')).toBe(String(28 / 17));
    expect($<HTMLSelectElement>('#setting-lang').value).toBe('pt');
    expect($('#content .welcome-text').textContent).toBe(t('welcomeBody', 'pt'));
    expect($('#tree .group-title').textContent).toBe(t('groupTitle_abhidhamma', 'pt'));
  });

  it('does not rewrite settings when uiLang already equals translationLang', async () => {
    await bootApp();
    expect(localStorage.getItem('atp.settings.v1')).toBeNull();
    expect(document.documentElement.style.getPropertyValue('--font-scale')).toBe('1');
  });

  it('applies data-i18n, placeholder, title and aria-label attributes (empty keys are ignored)', async () => {
    document.body.innerHTML = '';
    await bootApp({
      storage: { 'atp.settings.v1': JSON.stringify({ translationLang: 'es', uiLang: 'es' }) },
      html: indexHtml.replace(
        '<div id="tree" class="tree"></div>',
        '<div id="tree" class="tree"></div><span id="k1" data-i18n="">keep1</span><input id="k2" data-i18n-placeholder="" placeholder="keep2"><b id="k3" data-i18n-title="" title="keep3"></b><b id="k4" data-i18n-aria-label="" aria-label="keep4"></b><b id="k5" data-i18n-aria-label="close"></b><b id="k6" data-i18n-title="close"></b>'
      ),
    });
    expect($('#k1').textContent).toBe('keep1');
    expect($<HTMLInputElement>('#k2').placeholder).toBe('keep2');
    expect($('#k3').title).toBe('keep3');
    expect($('#k4').getAttribute('aria-label')).toBe('keep4');
    expect($('#k5').getAttribute('aria-label')).toBe(t('close', 'es'));
    expect($('#k6').title).toBe(t('close', 'es'));
    expect($<HTMLInputElement>('#dict-search').placeholder).toBe(t('dictPlaceholder', 'es'));
  });

  it('service worker: registers service-worker.js, updates it, and deletes only foreign caches', async () => {
    const update = vi.fn(async () => {});
    const register = vi.fn(async () => ({ update }));
    Object.defineProperty(navigator, 'serviceWorker', { value: { register }, configurable: true });
    const del = vi.fn(async () => true);
    (window as any).caches = {
      keys: async () => ['old-v1', APP_OFFLINE_CACHE_NAME, VAULT_CACHE_NAME, 'other'],
      delete: del,
    };
    await bootApp();
    await waitUntil(() => expect(update).toHaveBeenCalledTimes(1));
    expect(register).toHaveBeenCalledWith('service-worker.js');
    await waitUntil(() => expect(del).toHaveBeenCalledTimes(2));
    expect(del.mock.calls.map((c: any[]) => c[0]).sort()).toEqual(['old-v1', 'other']);
  });

  it('service worker without Cache API: only registers; registration failure is logged', async () => {
    const register = vi.fn(async () => {
      throw new Error('sw boom');
    });
    Object.defineProperty(navigator, 'serviceWorker', { value: { register }, configurable: true });
    await bootApp();
    await waitUntil(() => expect(error).toHaveBeenCalledWith('Service Worker registration failed: ', expect.objectContaining({ message: 'sw boom' })));
    expect(register).toHaveBeenCalledTimes(1);
  });

  it('a rejecting caches.keys() is swallowed', async () => {
    Object.defineProperty(navigator, 'serviceWorker', { value: { register: async () => ({ update: async () => {} }) }, configurable: true });
    (window as any).caches = { keys: async () => { throw new Error('nope'); }, delete: vi.fn() };
    await bootApp();
    await vi.waitFor(() => expect((window as any).caches.delete).not.toHaveBeenCalled());
    expect($('#tree ul')).not.toBeNull();
  });

  it('no serviceWorker support: nothing is registered', async () => {
    const keys = vi.fn(async () => ['x']);
    (window as any).caches = { keys, delete: vi.fn() };
    await bootApp();
    expect(keys).not.toHaveBeenCalled();
  });

  it('panel-only hash (#/settings) activates that panel and shows the welcome text', async () => {
    await bootApp({ hash: '#/settings' });
    expect($('#panel-settings').classList.contains('active')).toBe(true);
    expect($('#panel-tipitaka').classList.contains('active')).toBe(false);
    expect($('.rail-btn[data-panel="settings"]').classList.contains('active')).toBe(true);
    expect($('#content .welcome')).not.toBeNull();
  });

  it('tipitaka panel hash with no work keeps the tipitaka panel and renders welcome', async () => {
    await bootApp({ hash: '#/tipitaka' });
    expect($('#panel-tipitaka').classList.contains('active')).toBe(true);
    expect($('#content .welcome')).not.toBeNull();
  });
});

describe('app.ts selectWork', () => {
  it('loads from the hash: breadcrumb, part tabs (null part skipped), indicator, nav buttons, segments, history, hash normalised', async () => {
    vi.useFakeTimers();
    const h = await bootApp({ hash: '#/tipitaka/dhammasangani/mula/1?seg=12', waitFor: () => expect($('#chunk-indicator').textContent).toBe('2 / 3') });
    await vi.waitFor(() => expect($$('#history-list .side-item')).toHaveLength(1));
    expect($('#breadcrumb').textContent).toBe('Abhidhamma Piṭaka › Dhammasaṅgaṇī');
    const tabs = $$('#part-tabs .part-tab');
    expect(tabs.map((b) => b.textContent)).toEqual(['Mūla', 'Aṭṭhakathā']);
    expect(tabs.map((b) => b.classList.contains('active'))).toEqual([true, false]);
    expect($<HTMLButtonElement>('#prev-chunk').disabled).toBe(false);
    expect($<HTMLButtonElement>('#next-chunk').disabled).toBe(false);
    expect(h.calls).toContain('data/works/dhammasangani/mula__1.json');
    expect($$('#content .seg').map((s) => s.dataset.segId)).toEqual(['11', '12']);
    const target = $('#content .seg[data-seg-id="12"]');
    expect(target.classList.contains('seg-flash')).toBe(true);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
    await vi.advanceTimersByTimeAsync(1600);
    expect(target.classList.contains('seg-flash')).toBe(false);
    expect($('#history-list .side-item').textContent).toBe('Dhammasaṅgaṇī — Mūla');
    await vi.waitFor(() => expect(location.hash).toBe('#/tipitaka/dhammasangani/mula/1'));
    expect($('#toc-nav').style.display).toBe('');
    expect($('#content').classList.contains('dossier-content-mode')).toBe(false);
    expect($('.node-label.leaf-active')?.getAttribute('data-part-key')).toBe('mula');
  });

  it.each([
    ['too large -> last chunk', '99', '3 / 3', 'mula__2.json'],
    ['negative -> first chunk', '-4', '1 / 3', 'mula__0.json'],
    ['malformed (NaN) -> first chunk', 'abc', '1 / 3', 'mula__0.json'],
  ])('chunk index %s', async (_n, seg, indicator, file) => {
    const h = await bootApp({ hash: `#/tipitaka/dhammasangani/mula/${seg}`, waitFor: () => expect($('#chunk-indicator').textContent).toBe(indicator) });
    expect(h.calls.filter((c) => c.includes('data/works/dhammasangani/mula__'))).toEqual([`data/works/dhammasangani/${file}`]);
    expect($<HTMLButtonElement>('#next-chunk').disabled).toBe(indicator === '3 / 3');
    expect($<HTMLButtonElement>('#prev-chunk').disabled).toBe(indicator === '1 / 3');
  });

  it('?seg for a segment that is not in the chunk does not flash anything or fail', async () => {
    await bootApp({ hash: '#/tipitaka/dhammasangani/mula/0?seg=999', waitFor: () => expect($$('#content .seg')).toHaveLength(2) });
    expect(document.querySelector('.seg-flash')).toBeNull();
  });

  it('unknown work and unknown / null part say that the text was not found', async () => {
    const h = await bootApp({ hash: '#/tipitaka/nope/mula/0' });
    await vi.waitFor(() => expect(logged(warn)).toContain('obra desconhecida: nope'));
    expect($('#breadcrumb').textContent).toBe('');
    expect($('#chunk-indicator').textContent).toBe('');
    expect($('#content').textContent).toBe(t('textNotFound', 'en'));
    expect(h.calls.filter((c) => c.includes('data/works/'))).toEqual([]);

    await bootApp({ hash: '#/tipitaka/dhammasangani/zzz/0' });
    await vi.waitFor(() => expect(logged(warn)).toContain('parte desconhecida: dhammasangani/zzz'));
    expect($('#breadcrumb').textContent).toBe('');

    warn.mockClear();
    await bootApp({ hash: '#/tipitaka/dhammasangani/ghost/0' });
    await vi.waitFor(() => expect(logged(warn)).toContain('parte desconhecida: dhammasangani/ghost'));
    expect($('#content').textContent).toBe(t('textNotFound', 'en'));
  });

  it('says so and logs when the chunk cannot be loaded', async () => {
    await bootApp({
      hash: '#/tipitaka/dhammasangani/mula/0',
      router: (u) => (u.includes('mula__0.json') ? new Response('x', { status: 500 }) : undefined),
      waitFor: () => expect($('#content').textContent).toBe(t('loadFailed', 'en')),
    });
    expect($('#breadcrumb').textContent).toContain('Dhammasaṅgaṇī');
    expect(logged(error)).toContain('não foi possível carregar o fragmento');
    expect($$('#history-list .side-item')).toHaveLength(0);
  });

  it('a part with no files logs an error and leaves the loading placeholder', async () => {
    await bootApp({ hash: '#/tipitaka/countwork/anutika/0' });
    await vi.waitFor(() => expect(logged(error)).toContain('fragmento inexistente para countwork/anutika[0]'));
    expect($('#content').textContent).toBe(t('loading', 'en'));
    expect($('#chunk-indicator').textContent).toBe('1 / 0');
  });

  it('keeps only the latest of two overlapping loads (success then late success)', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await bootApp({
      router: (u) =>
        u.includes('mula__0.json')
          ? gate.then(() => json(chunk(1)))
          : undefined,
    });
    $('.node-label:not(.leaf)').click(); // expand first work label
    openWorkByTree('dhammasangani', 'mula');
    openWorkByTree('dhammasangani', 'attha');
    await waitUntil(() => expect($$('#content .seg').length).toBe(2));
    expect($('.part-tab.active').textContent).toBe('Aṭṭhakathā');
    release();
    await new Promise((r) => setTimeout(r, 20));
    expect($('.part-tab.active').textContent).toBe('Aṭṭhakathā');
    expect($$('#history-list .side-item').map((e) => e.textContent)).toEqual(['Dhammasaṅgaṇī — Aṭṭhakathā']);
  });

  it('a late failure of an outdated load does not replace newer content', async () => {
    let fail!: () => void;
    const gate = new Promise<void>((_r, rej) => (fail = () => rej(new Error('late'))));
    await bootApp({
      router: (u) => (u.includes('mula__0.json') ? (gate.then(() => json([])) as any) : undefined),
    });
    openWorkByTree('dhammasangani', 'mula');
    openWorkByTree('dhammasangani', 'attha');
    await waitUntil(() => expect($$('#content .seg').length).toBe(2));
    fail();
    await new Promise((r) => setTimeout(r, 20));
    expect($$('#content .seg').length).toBe(2);
    expect($('#content').textContent).not.toContain(t('noResults', 'en'));
  });

  it('a late HTTP failure of an outdated load is ignored as well', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await bootApp({
      router: (u) => (u.includes('mula__0.json') ? (gate.then(() => new Response('x', { status: 500 })) as any) : undefined),
    });
    openWorkByTree('dhammasangani', 'mula');
    openWorkByTree('dhammasangani', 'attha');
    await waitUntil(() => expect($$('#content .seg').length).toBe(2));
    release();
    await new Promise((r) => setTimeout(r, 20));
    expect($$('#content .seg').length).toBe(2);
    expect(logged(error)).not.toContain('não foi possível carregar o fragmento');
  });

  it('history items re-open their chunk; part tabs switch part', async () => {
    const h = await bootApp({ hash: '#/tipitaka/dhammasangani/mula/1', waitFor: () => expect($$('#history-list .side-item')).toHaveLength(1) });
    $$('#part-tabs .part-tab')[1]!.click();
    await waitUntil(() => expect($('.part-tab.active').textContent).toBe('Aṭṭhakathā'));
    await waitUntil(() => expect($$('#history-list .side-item')).toHaveLength(2));
    expect($$('#history-list .side-item').map((e) => e.textContent)).toEqual(['Dhammasaṅgaṇī — Aṭṭhakathā', 'Dhammasaṅgaṇī — Mūla']);
    $$('#history-list .side-item')[1]!.click();
    await waitUntil(() => expect($('#chunk-indicator').textContent).toBe('2 / 3'));
    expect(h.calls.filter((c) => c.includes('mula__1.json')).length).toBeGreaterThanOrEqual(1);
  });

  it('on narrow screens opening a text collapses the side panel once; an already collapsed panel is left alone', async () => {
    await bootApp({ width: 800 });
    openWorkByTree('dhammasangani', 'mula');
    await waitUntil(() => expect($('#side-panel').classList.contains('collapsed')).toBe(true));
    expect(document.documentElement.style.getPropertyValue('--panel-w')).toBe('0px');
    expect($('#panel-collapse').textContent).toBe('›');
    document.documentElement.style.setProperty('--panel-w', '123px');
    $('#panel-collapse').textContent = 'X';
    $('#next-chunk').click();
    await waitUntil(() => expect($('#chunk-indicator').textContent).toBe('2 / 3'));
    expect(document.documentElement.style.getPropertyValue('--panel-w')).toBe('123px');
    expect($('#panel-collapse').textContent).toBe('X');
  });

  it('on wide screens (>860) the side panel is left expanded', async () => {
    await bootApp({ width: 861 });
    openWorkByTree('dhammasangani', 'mula');
    await waitUntil(() => expect($$('#content .seg').length).toBe(2));
    expect($('#side-panel').classList.contains('collapsed')).toBe(false);
  });

  it('exactly 860px counts as narrow', async () => {
    await bootApp({ width: 860 });
    openWorkByTree('dhammasangani', 'mula');
    await waitUntil(() => expect($('#side-panel').classList.contains('collapsed')).toBe(true));
  });

  it('collapse on narrow screens tolerates missing collapse button / side panel elements', async () => {
    await bootApp({ width: 800 });
    $('#panel-collapse').remove();
    openWorkByTree('dhammasangani', 'mula');
    await waitUntil(() => expect($('#side-panel').classList.contains('collapsed')).toBe(true));
    document.body.appendChild($('#tree'));
    document.body.appendChild($('#history-list'));
    $('#side-panel').remove();
    openWorkByTree('dhammasangani', 'attha');
    await waitUntil(() => expect($('.part-tab.active').textContent).toBe('Aṭṭhakathā'));
    await waitUntil(() => expect($$('#content .seg')).toHaveLength(2));
  });

  it('prev/next buttons walk chunks; disabled state follows position; guards ignore edge clicks', async () => {
    await bootApp({ hash: '#/tipitaka/dhammasangani/mula/0', waitFor: () => expect($('#chunk-indicator').textContent).toBe('1 / 3') });
    expect($<HTMLButtonElement>('#prev-chunk').disabled).toBe(true);
    $('#next-chunk').click();
    await waitUntil(() => expect($('#chunk-indicator').textContent).toBe('2 / 3'));
    $('#next-chunk').click();
    await waitUntil(() => expect($('#chunk-indicator').textContent).toBe('3 / 3'));
    expect($<HTMLButtonElement>('#next-chunk').disabled).toBe(true);
    $('#prev-chunk').click();
    await waitUntil(() => expect($('#chunk-indicator').textContent).toBe('2 / 3'));
    $('#prev-chunk').click();
    await waitUntil(() => expect($('#chunk-indicator').textContent).toBe('1 / 3'));
    // force-click the disabled-looking edges: guards must keep the position
    const prev = $<HTMLButtonElement>('#prev-chunk');
    prev.disabled = false;
    prev.click();
    await new Promise((r) => setTimeout(r, 20));
    expect($('#chunk-indicator').textContent).toBe('1 / 3');
    $('#next-chunk').click();
    await waitUntil(() => expect($('#chunk-indicator').textContent).toBe('2 / 3'));
    $('#next-chunk').click();
    await waitUntil(() => expect($('#chunk-indicator').textContent).toBe('3 / 3'));
    const next = $<HTMLButtonElement>('#next-chunk');
    next.disabled = false;
    next.click();
    await new Promise((r) => setTimeout(r, 20));
    expect($('#chunk-indicator').textContent).toBe('3 / 3');
  });

  it('single-part work in tree opens on label click', async () => {
    await bootApp();
    const label = $$('.node-label:not(.leaf)').find((l) => l.textContent!.includes('Single Part Work'))!;
    label.click();
    await waitUntil(() => expect($('#breadcrumb').textContent).toBe('Abhidhamma Piṭaka › Single Part Work'));
    expect($('.part-tab').textContent).toBe('Ṭīkā');
  });
});

describe('app.ts dossier', () => {
  it('opens from the tree: breadcrumb, content mode, toc hidden, leaf active, hash, chapter nav with all passages', async () => {
    await bootApp();
    $('.dossier-leaf').click();
    await waitUntil(() => expect($('#content').classList.contains('dossier-content-mode')).toBe(true));
    await waitUntil(() => expect(document.querySelector('#content .dossier-root')).not.toBeNull());
    expect($('#breadcrumb').textContent).toBe('Thematic Dossiers › Sukkhavipassaka & Paññāvimutta');
    expect($('#toc-nav').style.display).toBe('none');
    expect($('.dossier-leaf').classList.contains('leaf-active')).toBe(true);
    expect($$('#part-tabs button')).toHaveLength(0);
    await waitUntil(() => expect(location.hash).toBe('#/dossier/sukkhavipassaka'));
    const nav = $('#chapter-nav');
    expect(nav.hidden).toBe(false);
    expect(nav.querySelector('.chapter-nav-btn span')!.textContent).toBe(String(dossierPassageCount()));
    const items = $$('#chapter-nav .chapter-nav-list li');
    expect(items).toHaveLength(dossierPassageCount());
    expect(items[0]!.querySelector('.chap-num')!.textContent).toBe('1.');
    expect(items[0]!.querySelector('.chap-text')!.textContent).toBe('Susīma Sutta: Liberated by Wisdom');
  });

  it('chapter-nav button toggles list/aria-expanded/open class and stops propagation; item click closes and flashes the passage; outside click closes', async () => {
    vi.useFakeTimers();
    await bootApp({ hash: '#/dossier/sukkhavipassaka', waitFor: () => expect($('#chapter-nav').hidden).toBe(false) });
    const btn = $('.chapter-nav-btn');
    const list = $('.chapter-nav-list');
    expect(list.hidden).toBe(true);
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    btn.click();
    expect(list.hidden).toBe(false);
    expect(btn.classList.contains('open')).toBe(true);
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    btn.click();
    expect(list.hidden).toBe(true);
    expect(btn.classList.contains('open')).toBe(false);
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    btn.click();
    document.body.click();
    expect(list.hidden).toBe(true);
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    btn.click();
    list.querySelectorAll('li')[2]!.click();
    expect(list.hidden).toBe(true);
    const card = $('.dossier-passage-card[data-passage-num="3"]');
    expect(card.classList.contains('seg-flash')).toBe(true);
    await vi.advanceTimersByTimeAsync(1600);
    expect(card.classList.contains('seg-flash')).toBe(false);
  });

  it('?p= selects the passage on load; hash change to the same dossier scrolls (and collapses on narrow screens); without ?p nothing happens', async () => {
    vi.useFakeTimers();
    await bootApp({ hash: '#/dossier/sukkhavipassaka?p=4', waitFor: () => expect(document.querySelector('.dossier-passage-card')).not.toBeNull() });
    expect($('.dossier-passage-card[data-passage-num="4"]').classList.contains('seg-flash')).toBe(true);
    await vi.advanceTimersByTimeAsync(1600);

    const c2 = $('.dossier-passage-card[data-passage-num="2"]');
    history.replaceState(null, '', '#/dossier/sukkhavipassaka?p=2');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(c2.classList.contains('seg-flash')).toBe(true);
    expect($('#side-panel').classList.contains('collapsed')).toBe(false);
    await vi.advanceTimersByTimeAsync(1600);

    setWidth(500);
    const c5 = $('.dossier-passage-card[data-passage-num="5"]');
    history.replaceState(null, '', '#/dossier/sukkhavipassaka?p=5');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(c5.classList.contains('seg-flash')).toBe(true);
    expect($('#side-panel').classList.contains('collapsed')).toBe(true);
    await vi.advanceTimersByTimeAsync(1600);

    history.replaceState(null, '', '#/dossier/sukkhavipassaka');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(document.querySelector('.seg-flash')).toBeNull();
  });

  it('hashchange to the same dossier before its controller exists is a safe no-op', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await bootApp({
      router: (u) => (u.includes('sukkhavipassaka.html') ? (gate.then(() => new Response(dossierHtml)) as any) : undefined),
    });
    $('.dossier-leaf').click();
    await waitUntil(() => expect($('#breadcrumb').textContent).toContain('Dossiers'));
    history.replaceState(null, '', '#/dossier/sukkhavipassaka?p=2');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    release();
    await waitUntil(() => expect(document.querySelector('.dossier-passage-card')).not.toBeNull());
    expect(document.querySelector('.seg-flash')).toBeNull();
  });

  it('hashchange from a text to a dossier loads the dossier; an unknown one leaves nothing of it on screen', async () => {
    await bootApp({ hash: '#/tipitaka/dhammasangani/mula/0', waitFor: () => expect($$('#content .seg')).toHaveLength(2) });
    history.replaceState(null, '', '#/dossier/sukkhavipassaka?p=1');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await waitUntil(() => expect(document.querySelector('.dossier-passage-card')).not.toBeNull());
    expect($('#toc-nav').style.display).toBe('none');
    history.replaceState(null, '', '#/dossier/does-not-exist');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await vi.waitFor(() => expect(logged(warn)).toContain('dossiê desconhecido: does-not-exist'));
    expect($('#content').textContent).toBe(t('textNotFound', 'en'));
    expect($('#breadcrumb').textContent).toBe('');
    expect($('#chapter-nav').hidden).toBe(true);
    expect($('#content').classList.contains('dossier-content-mode')).toBe(false);
  });

  it('selecting a work after a dossier restores reader chrome and clears dossier state', async () => {
    await bootApp({ hash: '#/dossier/sukkhavipassaka', waitFor: () => expect($('#chapter-nav').hidden).toBe(false) });
    openWorkByTree('dhammasangani', 'mula');
    await waitUntil(() => expect($$('#content .seg')).toHaveLength(2));
    expect($('#toc-nav').style.display).toBe('');
    expect($('#content').classList.contains('dossier-content-mode')).toBe(false);
    expect($('#breadcrumb').textContent).toBe('Abhidhamma Piṭaka › Dhammasaṅgaṇī');
    await waitUntil(() => expect(location.hash).toBe('#/tipitaka/dhammasangani/mula/0'));
  });

  it('dossier load failure says so; no hash update', async () => {
    await bootApp({ router: (u) => (u.includes('sukkhavipassaka.html') ? new Response('x', { status: 500 }) : undefined) });
    $('.dossier-leaf').click();
    await waitUntil(() => expect($('#content').textContent).toBe(t('loadFailed', 'en')));
    expect(logged(error)).toContain('não foi possível carregar o dossiê');
    expect(location.hash).not.toBe('#/dossier/sukkhavipassaka');
    expect($('#chapter-nav').hidden).toBe(true);
  });

  it.each([
    ['dossier', 'sukkhavipassaka.html', '#/dossier/sukkhavipassaka', '#/dossier/sukkhavipassaka?p=2', '.dossier-root'],
    ['text', 'mula__0.json', '#/tipitaka/dhammasangani/mula/0', '#/tipitaka/dhammasangani/mula/0?seg=1', '.seg'],
  ])('a link to a %s that could not be loaded tries again; once loaded, it is not loaded twice', async (_n, file, hash, again, ready) => {
    let failures = 1;
    let requests = 0;
    await bootApp({ hash, skipWait: true, router: (u) => (u.includes(file) && (requests++, failures-- > 0) ? new Response('x', { status: 500 }) : undefined) });
    await waitUntil(() => expect($('#content').textContent).toBe(t('loadFailed', 'en')));
    location.hash = again;
    await waitUntil(() => expect(document.querySelector(`#content ${ready}`)).not.toBeNull());
    const loaded = requests;
    location.hash = `${hash}?`;
    await new Promise((r) => setTimeout(r, 30));
    expect(requests).toBe(loaded);
  });

  it('an outdated dossier load (superseded by a work) neither renders nor errors', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await bootApp({
      router: (u) => (u.includes('sukkhavipassaka.html') ? (gate.then(() => new Response(dossierHtml)) as any) : undefined),
    });
    $('.dossier-leaf').click();
    openWorkByTree('dhammasangani', 'mula');
    await waitUntil(() => expect($$('#content .seg')).toHaveLength(2));
    release();
    await new Promise((r) => setTimeout(r, 30));
    expect($$('#content .seg')).toHaveLength(2);
    expect(document.querySelector('.dossier-root')).toBeNull();
    expect($('#breadcrumb').textContent).toContain('Dhammasaṅgaṇī');
  });

  it('an outdated dossier load that fails is ignored', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await bootApp({
      router: (u) => (u.includes('sukkhavipassaka.html') ? (gate.then(() => new Response('x', { status: 500 })) as any) : undefined),
    });
    $('.dossier-leaf').click();
    openWorkByTree('dhammasangani', 'mula');
    await waitUntil(() => expect($$('#content .seg')).toHaveLength(2));
    release();
    await new Promise((r) => setTimeout(r, 30));
    expect($$('#content .seg')).toHaveLength(2);
    expect(logged(error)).not.toContain('dossiê');
  });

  it('a dossier without passages keeps the chapter nav hidden; narrow screens collapse the panel after loading', async () => {
    await bootApp({
      width: 700,
      router: (u) => (u.includes('sukkhavipassaka.html') ? new Response('<div class="dossier-root"><p>none</p></div>') : undefined),
    });
    $('.dossier-leaf').click();
    await waitUntil(() => expect(document.querySelector('.dossier-root')).not.toBeNull());
    await waitUntil(() => expect($('#side-panel').classList.contains('collapsed')).toBe(true));
    expect($('#chapter-nav').hidden).toBe(true);
    expect($('#chapter-nav').innerHTML).toBe('');
  });

  it('dossier on narrow screens: already collapsed panel and missing collapse button are tolerated', async () => {
    await bootApp({ width: 700 });
    $('#panel-collapse').remove();
    $('.dossier-leaf').click();
    await waitUntil(() => expect($('#side-panel').classList.contains('collapsed')).toBe(true));
    // second load while already collapsed
    $('.dossier-leaf').click();
    await new Promise((r) => setTimeout(r, 20));
    expect($('#side-panel').classList.contains('collapsed')).toBe(true);
  });

  it('breadcrumb is left empty when the dossier disappears from the registry (re-render after language switch)', async () => {
    await bootApp({ hash: '#/dossier/sukkhavipassaka', waitFor: () => expect($('#chapter-nav').hidden).toBe(false) });
    const { DOSSIERS } = await import('../../src/dossier.js');
    const saved = DOSSIERS.splice(0, DOSSIERS.length);
    try {
      const sel = $<HTMLSelectElement>('#setting-lang');
      sel.value = 'pt';
      sel.dispatchEvent(new Event('change'));
      expect($('#breadcrumb').textContent).toBe('');
    } finally {
      DOSSIERS.push(...saved);
    }
  });

  it('language switch re-localizes the open dossier chrome, breadcrumb and tree group titles', async () => {
    await bootApp({ hash: '#/dossier/sukkhavipassaka', waitFor: () => expect($('#chapter-nav').hidden).toBe(false) });
    const node = $('[data-dossier-i18n]');
    const key = node.dataset.dossierI18n!;
    const sel = $<HTMLSelectElement>('#setting-lang');
    sel.value = 'pt';
    sel.dispatchEvent(new Event('change'));
    expect(node.textContent).toBe(t(key, 'pt'));
    expect($('#breadcrumb').textContent).toBe(`${t('groupTitle_dossiers', 'pt')} › Sukkhavipassaka & Paññāvimutta`);
    expect($('.dossier-leaf').classList.contains('leaf-active')).toBe(true);
    expect($('#tree .group-title').textContent).toBe(t('groupTitle_abhidhamma', 'pt'));
  });
});

describe('app.ts commentary modes and settings labels', () => {
  const open = (storage: Record<string, unknown>, work = 'the-buddhas-path') =>
    bootApp({
      storage: { 'atp.settings.v1': JSON.stringify(storage) },
      hash: `#/tipitaka/${work}/texto/0`,
      waitFor: () => expect($$('#content .seg').length).toBeGreaterThan(0),
    });
  const active = () => $$('#part-tabs .version-tab.active').map((b) => b.dataset.versionMode);
  const modes = () => $$('#part-tabs .version-tab').map((b) => b.dataset.versionMode);
  const labels = () => [$('#label-show-pali').textContent, $('#label-show-translation').textContent];
  const checks = () => [$<HTMLInputElement>('#setting-show-pali').checked, $<HTMLInputElement>('#setting-show-translation').checked];
  const seg2 = () => $('#content .seg[data-seg-id="2"]');

  it('trilingual work offers 5 modes, bilingual offers 3', async () => {
    await open({ translationLang: 'pt', commentaryMode: 'en+pt' });
    expect(modes()).toEqual(['en', 'en+pt', 'en+es', 'pt', 'es']);
    expect($$('#part-tabs .version-tab').map((b) => b.textContent)).toEqual(
      ['verEn', 'verEnPt', 'verEnEs', 'verPt', 'verEs'].map((k) => t(k, 'pt'))
    );
    await open({ translationLang: 'pt', commentaryMode: 'en+pt' }, 'bilingual-comm');
    expect(modes()).toEqual(['en', 'en+pt', 'pt']);
  });

  it('en: pali only; label says Portuguese in pt-less en UI; translation unchecked', async () => {
    await open({ translationLang: 'en', commentaryMode: 'en' });
    expect(active()).toEqual(['en']);
    expect(labels()).toEqual([t('settingShowOriginal', 'en'), t('settingShowPT', 'en')]);
    expect(checks()).toEqual([true, false]);
    expect(seg2().classList.contains('no-translation')).toBe(true);
    expect(seg2().querySelector('.translation-line')!.textContent).toBe('');
  });

  it('en in Spanish UI on an ES-capable work labels the translation checkbox as Spanish', async () => {
    await open({ translationLang: 'es', commentaryMode: 'en' });
    expect(labels()).toEqual([t('settingShowOriginal', 'es'), t('settingShowES', 'es')]);
    expect(checks()).toEqual([true, false]);
  });

  it('en in Spanish UI on a bilingual (no ES) work labels it Portuguese', async () => {
    await open({ translationLang: 'es', commentaryMode: 'en' }, 'bilingual-comm');
    expect(active()).toEqual(['en']);
    expect(labels()).toEqual([t('settingShowOriginal', 'es'), t('settingShowPT', 'es')]);
  });

  it('en+pt: both checked, Portuguese text rendered', async () => {
    await open({ translationLang: 'pt', commentaryMode: 'en+pt' });
    expect(active()).toEqual(['en+pt']);
    expect(labels()).toEqual([t('settingShowOriginal', 'pt'), t('settingShowPT', 'pt')]);
    expect(checks()).toEqual([true, true]);
    expect(seg2().querySelector('.translation-line')!.textContent).toBe('O Dhamma é real.☆'.replace('☆', ''));
  });

  it('en+es: Spanish label; Spanish text falls back to Portuguese when es is empty', async () => {
    await open({ translationLang: 'es', commentaryMode: 'en+es' });
    expect(active()).toEqual(['en+es']);
    expect(labels()[1]).toBe(t('settingShowES', 'es'));
    expect(checks()).toEqual([true, true]);
    expect(seg2().querySelector('.translation-line')!.textContent).toBe('O Dhamma é real.');
    expect($('#content .seg[data-seg-id="1"] .translation-line')!.textContent).toBe('1. Prefacio Seg');
  });

  it('pt: pali hidden, translation shown', async () => {
    await open({ translationLang: 'pt', commentaryMode: 'pt' });
    expect(active()).toEqual(['pt']);
    expect(checks()).toEqual([false, true]);
    expect(seg2().classList.contains('no-pali')).toBe(true);
    expect(seg2().classList.contains('no-translation')).toBe(false);
  });

  it('es: pali hidden, Spanish label', async () => {
    await open({ translationLang: 'es', commentaryMode: 'es' });
    expect(active()).toEqual(['es']);
    expect(checks()).toEqual([false, true]);
    expect(labels()[1]).toBe(t('settingShowES', 'es'));
  });

  it('an unknown stored mode is replaced by the default of the language', async () => {
    await open({ translationLang: 'pt', commentaryMode: 'bogus' });
    expect(active()).toEqual(['en+pt']);
    expect(checks()).toEqual([true, true]);
    expect(seg2().querySelector('.translation-line')!.textContent).toBe('O Dhamma é real.');
  });

  it('null stored mode defaults from the language: es -> en+es, otherwise en+pt', async () => {
    await open({ translationLang: 'es', commentaryMode: null });
    expect(active()).toEqual(['en+es']);
    await open({ translationLang: 'en', commentaryMode: null });
    expect(active()).toEqual(['en+pt']);
  });

  it('a work without Spanish downgrades en+es -> en+pt and es -> pt, keeps en', async () => {
    await open({ translationLang: 'pt', commentaryMode: 'en+es' }, 'bilingual-comm');
    expect(active()).toEqual(['en+pt']);
    await open({ translationLang: 'pt', commentaryMode: 'es' }, 'bilingual-comm');
    expect(active()).toEqual(['pt']);
    await open({ translationLang: 'pt', commentaryMode: 'en' }, 'bilingual-comm');
    expect(active()).toEqual(['en']);
  });

  it('non-commentary texts use the plain labels and settings checkboxes', async () => {
    await bootApp({
      storage: { 'atp.settings.v1': JSON.stringify({ translationLang: 'pt', showPali: false, showTranslation: true }) },
      hash: '#/tipitaka/dhammasangani/mula/0',
      waitFor: () => expect($$('#content .seg').length).toBe(2),
    });
    expect(labels()).toEqual([t('settingShowPali', 'pt'), t('settingShowTranslation', 'pt')]);
    expect(checks()).toEqual([false, true]);
    expect($('#content .seg').classList.contains('no-pali')).toBe(true);
  });

  it('version tab click persists the mode and re-renders tabs, chapter nav and content', async () => {
    await open({ translationLang: 'pt', commentaryMode: 'en+pt' });
    $$('#part-tabs .version-tab')[3]!.click();
    expect(settingsStored().commentaryMode).toBe('pt');
    expect(active()).toEqual(['pt']);
    expect(seg2().classList.contains('no-pali')).toBe(true);
    expect(checks()).toEqual([true, true].map(() => false).fill(true, 1));
  });

  it('chapter-nav labels follow the commentary mode and fall back to TOC/segment translations', async () => {
    const labelsOf = () => $$('#chapter-nav .chapter-nav-list li .chap-text').map((e) => e.textContent);
    await open({ translationLang: 'pt', commentaryMode: 'en' });
    expect(labelsOf()).toEqual(['Preface', 'Chapter Two', 'Same', 'NoTrans']);
    await open({ translationLang: 'pt', commentaryMode: 'pt' });
    // segment pt wins over toc pt (tags stripped, leading numbering removed); chapter 4 has no pt at all
    expect(labelsOf()).toEqual(['Prefácio Seg', 'Capítulo Dois Seg', 'SAME', 'NoTrans']);
    await open({ translationLang: 'pt', commentaryMode: 'en+pt' });
    expect(labelsOf()).toEqual(['Preface · Prefácio Seg', 'Chapter Two · Capítulo Dois Seg', 'Same', 'NoTrans']);
    await open({ translationLang: 'es', commentaryMode: 'es' });
    expect(labelsOf()).toEqual(['Prefacio Seg', 'Capítulo Dos Seg', 'same', 'NoTrans']);
    await open({ translationLang: 'es', commentaryMode: 'en+es' });
    expect(labelsOf()).toEqual(['Preface · Prefacio Seg', 'Chapter Two · Capítulo Dos Seg', 'Same', 'NoTrans']);
  });

  it('chapter-nav labels use TOC translations before the chunk is loaded (no segments yet)', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await bootApp({
      storage: { 'atp.settings.v1': JSON.stringify({ translationLang: 'pt', commentaryMode: 'en+pt' }) },
      hash: '#/tipitaka/the-buddhas-path/texto/0',
      router: (u) => (u.includes('texto__0.json') ? (gate.then(() => json(COMM_CHUNK)) as any) : undefined),
      skipWait: true,
    });
    await waitUntil(() => expect($$('#chapter-nav .chapter-nav-list li').length).toBe(4));
    expect($$('#chapter-nav .chap-text').map((e) => e.textContent)).toEqual([
      'Preface · Prefácio',
      'Chapter Two · Capítulo Dois',
      'Same',
      'NoTrans',
    ]);
    release();
    await waitUntil(() => expect($$('#chapter-nav .chap-text')[0]!.textContent).toBe('Preface · Prefácio Seg'));
  });

  it('chapter-nav item click loads the chapter chunk with the segment id (flash) and closes the list', async () => {
    await open({ translationLang: 'pt', commentaryMode: 'en+pt' });
    $('.chapter-nav-btn').click();
    $$('#chapter-nav .chapter-nav-list li')[1]!.click();
    expect($('.chapter-nav-list').hidden).toBe(true);
    await waitUntil(() => expect($('#content .seg[data-seg-id="3"]').classList.contains('seg-flash')).toBe(true));
  });
});

describe('app.ts chapter nav for regular works (segment -> chunk mapping)', () => {
  const clickChapter = async (n: number) => {
    $('.chapter-nav-btn').click();
    $$('#chapter-nav .chapter-nav-list li')[n]!.click();
  };

  it('uses chunkStarts with binary search when lengths match', async () => {
    const h = await bootApp({ hash: '#/tipitaka/dhammasangani/mula/0', waitFor: () => expect($('#chapter-nav').hidden).toBe(false) });
    expect($('.chapter-nav-btn span').textContent).toBe('3');
    expect($$('#chapter-nav .chap-num').map((e) => e.textContent)).toEqual(['1.', '2.', '3.']);
    expect($$('#chapter-nav .chap-text').map((e) => e.textContent)).toEqual(['Cittuppāda', 'Rūpa', 'Nikkhepa']);
    await clickChapter(1); // id 15 -> chunk 1
    await waitUntil(() => expect($('#chunk-indicator').textContent).toBe('2 / 3'));
    expect(h.calls).toContain('data/works/dhammasangani/mula__1.json');
    await clickChapter(2); // id 25 -> chunk 2
    await waitUntil(() => expect($('#chunk-indicator').textContent).toBe('3 / 3'));
    await clickChapter(0); // id 1 -> chunk 0
    await waitUntil(() => expect($('#chunk-indicator').textContent).toBe('1 / 3'));
  });

  it('falls back to count/files proportions when there are no chunkStarts', async () => {
    await bootApp({ hash: '#/tipitaka/countwork/mula/0', waitFor: () => expect($('#chapter-nav').hidden).toBe(false) });
    await clickChapter(1); // id 12 -> floor(11/10)=1
    await waitUntil(() => expect($('#chunk-indicator').textContent).toBe('2 / 2'));
    await clickChapter(2); // id 25 -> min(2, 1) = 1
    await waitUntil(() => expect($('#chunk-indicator').textContent).toBe('2 / 2'));
    await clickChapter(0); // id 1 -> 0
    await waitUntil(() => expect($('#chunk-indicator').textContent).toBe('1 / 2'));
  });

  it('ignores chunkStarts whose length differs from files (uses count)', async () => {
    await bootApp({ hash: '#/tipitaka/countwork/tika/0', waitFor: () => expect($('#chapter-nav').hidden).toBe(false) });
    await clickChapter(0); // id 12 -> count path -> chunk 1
    await waitUntil(() => expect($('#chunk-indicator').textContent).toBe('2 / 2'));
  });

  it('without count every chapter maps to chunk 0', async () => {
    await bootApp({ hash: '#/tipitaka/countwork/attha/1', waitFor: () => expect($$('#content .seg').length).toBeGreaterThan(0) });
    expect($('#chunk-indicator').textContent).toBe('2 / 2');
    await clickChapter(0);
    await waitUntil(() => expect($('#chunk-indicator').textContent).toBe('1 / 2'));
  });

  it('hides the chapter nav for parts without chapters', async () => {
    await bootApp({ hash: '#/tipitaka/dhammasangani/attha/0', waitFor: () => expect($$('#content .seg').length).toBe(2) });
    expect($('#chapter-nav').hidden).toBe(true);
    expect($('#chapter-nav').innerHTML).toBe('');
  });

  it('chapter-nav button toggles aria-expanded and class, stops propagation, and a document click closes it', async () => {
    await bootApp({ hash: '#/tipitaka/dhammasangani/mula/0', waitFor: () => expect($('#chapter-nav').hidden).toBe(false) });
    const btn = $('.chapter-nav-btn');
    const list = $('.chapter-nav-list');
    expect(list.hidden).toBe(true);
    btn.click();
    expect([list.hidden, btn.classList.contains('open'), btn.getAttribute('aria-expanded')]).toEqual([false, true, 'true']);
    btn.click();
    expect([list.hidden, btn.classList.contains('open'), btn.getAttribute('aria-expanded')]).toEqual([true, false, 'false']);
    btn.click();
    document.body.click();
    expect([list.hidden, btn.classList.contains('open'), btn.getAttribute('aria-expanded')]).toEqual([true, false, 'false']);
  });
});
