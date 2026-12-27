import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { searchIndexFiles, searchResponse } from './search-index-helper.js';
import { t } from '../../src/i18n.js';
import { APP_OFFLINE_CACHE_NAME } from '../../src/abhidhamma-srs/offline-store.js';
import { IN_BROWSER } from '../setup/environment.js';
import { bootApp, disposeBoot, MANIFEST, json, $, $$, waitUntil, setWidth, setHeight, openWorkByTree, indexHtml } from './cov-shell-helpers.js';

let log: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  log = vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  disposeBoot();
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete (navigator as any).serviceWorker;
  delete (navigator as any).storage;
  delete (navigator as any).standalone;
  delete (window as any).caches;
  delete (window as any).matchMedia;
  delete (window as any).__deferredPwaPrompt;
  delete (HTMLElement.prototype as any).offsetWidth;
  delete (HTMLElement.prototype as any).offsetHeight;
  history.replaceState(null, '', '/');
  setWidth(1024);
  setHeight(768);
});

const stored = () => JSON.parse(localStorage.getItem('atp.settings.v1') ?? 'null');
const settingsOf = (o: Record<string, unknown>) => ({ 'atp.settings.v1': JSON.stringify(o) });
const readerOn = (hash = '#/tipitaka/dhammasangani/mula/0') =>
  ({ hash, waitFor: () => expect($$('#content .seg').length).toBeGreaterThan(0) });

const NOTE_CHUNK = [
  { id: 1, rend: 'bodytext', paranum: null, pali: 'Kusalā <sup class="var-note" data-note="0">1</sup> dhammā <sup class="var-note" data-note="7">2</sup>', en: '', pt: 'Benéfico', es: '', notes: ['sī. kusalā'] },
  { id: 2, rend: 'bodytext', paranum: null, pali: '', en: '', pt: 'Só tradução PT', es: '', notes: [] },
  { id: 3, rend: 'bodytext', paranum: null, pali: '', en: '', pt: '', es: '' },
  { id: 4, rend: 'bodytext', paranum: null, pali: 'x'.repeat(100), en: '', pt: 'longo', es: '' },
];
const noteRouter = (u: string) => (u.includes('dhammasangani/mula__0.json') ? json(NOTE_CHUNK) : undefined);

describe('app.ts note tooltip', () => {
  const stubSize = (w: number, h: number) => {
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get() { return this.id === 'note-tooltip' ? w : 0; } });
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get() { return this.id === 'note-tooltip' ? h : 0; } });
  };
  const enter = (x: number, y: number, idx = 0) => {
    $$('.var-note')[idx]!.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true, clientX: x, clientY: y }));
    return $('#note-tooltip');
  };
  const open = () => bootApp({ ...readerOn(), router: noteRouter });

  it('shows the note text next to the cursor (+12px) using 240x40 fallbacks, then hides on mouseleave', async () => {
    await open();
    const tip = $('#note-tooltip');
    expect(tip.classList.contains('hidden')).toBe(true);
    enter(100, 100);
    expect(tip.textContent).toBe('sī. kusalā');
    expect(tip.classList.contains('hidden')).toBe(false);
    expect([tip.style.left, tip.style.top, tip.style.visibility]).toEqual(['112px', '112px', '']);
    $$('.var-note')[0]!.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
    expect(tip.classList.contains('hidden')).toBe(true);
  });

  it('notes without text for the index do not open the tooltip', async () => {
    await open();
    enter(100, 100, 1);
    expect($('#note-tooltip').classList.contains('hidden')).toBe(true);
  });

  it('flips left of the cursor on right overflow and above on bottom overflow', async () => {
    await open();
    const tip = enter(1000, 750);
    expect(tip.style.left).toBe('748px'); // 1000-240-12
    expect(tip.style.top).toBe('698px'); // 750-40-12
  });

  it('uses the real tooltip size when available', async () => {
    stubSize(100, 60);
    await open();
    expect([enter(500, 300).style.left, $('#note-tooltip').style.top]).toEqual(['512px', '312px']);
    enter(1000, 300);
    expect($('#note-tooltip').style.left).toBe('888px'); // 1000-100-12
    enter(0, 745);
    expect($('#note-tooltip').style.top).toBe('673px'); // 745-60-12
  });

  it('clamps to the viewport margins (8px) and to the far edge when the cursor is outside the viewport', async () => {
    await open();
    setWidth(100);
    expect(enter(10, 100).style.left).toBe('8px');
    setWidth(1024);
    enter(1100, 100);
    expect($('#note-tooltip').style.left).toBe('776px'); // min(848, 1024-240-8)
    enter(100, -50);
    expect($('#note-tooltip').style.top).toBe('8px');
    enter(100, 900);
    expect($('#note-tooltip').style.top).toBe('720px'); // min(848, 768-40-8)
  });

  it('falls back to documentElement client size, then to 1024x768, when window size is 0', async () => {
    await open();
    setWidth(0);
    setHeight(0);
    Object.defineProperty(document.documentElement, 'clientWidth', { value: 500, configurable: true });
    Object.defineProperty(document.documentElement, 'clientHeight', { value: 300, configurable: true });
    const tip = enter(400, 250);
    expect(tip.style.left).toBe('148px'); // flipped within 500
    expect(tip.style.top).toBe('198px'); // flipped within 300
    Object.defineProperty(document.documentElement, 'clientWidth', { value: 0, configurable: true });
    Object.defineProperty(document.documentElement, 'clientHeight', { value: 0, configurable: true });
    enter(1000, 750);
    expect($('#note-tooltip').style.left).toBe('748px');
    expect($('#note-tooltip').style.top).toBe('698px');
    delete (document.documentElement as any).clientWidth;
    delete (document.documentElement as any).clientHeight;
  });
});

describe('app.ts bookmarks and content re-render', () => {
  it('toggles bookmarks from the reader: stores snippet (pali, else translation, sliced to 80), updates glyph and sidebar list', async () => {
    await bootApp({ ...readerOn(), router: noteRouter, storage: settingsOf({ translationLang: 'pt', uiLang: 'pt' }) });
    const btn = (id: number) => $<HTMLButtonElement>(`.seg[data-seg-id="${id}"] .bookmark-toggle`);
    expect(btn(1).textContent).toBe('☆');
    btn(1).click();
    expect(btn(1).textContent).toBe('★');
    btn(2).click();
    btn(3).click();
    btn(4).click();
    const bm = JSON.parse(localStorage.getItem('atp.bookmarks.v1')!);
    expect(bm.map((b: any) => [b.segId, b.snippet])).toEqual([
      [4, 'x'.repeat(80)],
      [3, ''],
      [2, 'Só tradução PT'],
      [1, 'Kusalā 1 dhammā 2'],
    ]);
    expect(bm[0]).toMatchObject({ workId: 'dhammasangani', partKey: 'mula', chunk: 0 });
    const items = $$('#bookmark-list .side-item').map((e) => e.textContent);
    expect(items).toEqual(['x'.repeat(80), 'Dhammasaṅgaṇī — Mūla', 'Só tradução PT', 'Kusalā 1 dhammā 2']);
    btn(1).click();
    expect(btn(1).textContent).toBe('☆');
    expect($$('#bookmark-list .side-item')).toHaveLength(3);
    for (const id of [2, 3, 4]) btn(id).click();
    expect($('#bookmark-list').textContent).toBe(t('emptyBookmarks', 'pt'));
  });

  it('the translation fallback for the snippet follows translationLang', async () => {
    await bootApp({ ...readerOn(), router: (u) => (u.includes('mula__0.json') ? json([{ id: 1, rend: 'x', paranum: null, pali: '', en: 'English words', pt: 'Palavras', es: 'Palabras' }]) : undefined), storage: settingsOf({ translationLang: 'es' }) });
    $<HTMLButtonElement>('.bookmark-toggle').click();
    expect(JSON.parse(localStorage.getItem('atp.bookmarks.v1')!)[0].snippet).toBe('Palabras');
  });

  it('history and bookmarks of a work that is no longer in the library keep a readable label', async () => {
    const gone = { workId: 'gone-work', partKey: 'mula', chunk: 0, ts: 1 };
    await bootApp({
      storage: {
        'atp.history.v1': JSON.stringify([{ ...gone, title: 'Old title' }]),
        'atp.bookmarks.v1': JSON.stringify([{ ...gone, segId: 1, snippet: '' }]),
      },
      waitFor: () => expect($$('#bookmark-list .side-item')).toHaveLength(1),
    });
    expect($('#history-list .side-item').textContent).toBe('Old title');
    expect($('#bookmark-list .side-item').textContent).toBe('gone-work');
  });

  it('clicking a bookmark opens its chunk and segment', async () => {
    localStorage.clear();
    await bootApp({
      ...readerOn('#'),
      storage: { 'atp.bookmarks.v1': JSON.stringify([{ workId: 'dhammasangani', partKey: 'mula', chunk: 1, segId: 12, snippet: 'saved one', ts: 1 }]) },
      skipWait: false,
      waitFor: () => expect($$('#bookmark-list .side-item')).toHaveLength(1),
    });
    $('#bookmark-list .side-item').click();
    await waitUntil(() => expect($('#chunk-indicator').textContent).toBe('2 / 3'));
    await waitUntil(() => expect($('.seg[data-seg-id="12"]').classList.contains('seg-flash')).toBe(true));
  });

  it('re-rendering keeps the scroll offset only when it is > 0', async () => {
    vi.useFakeTimers();
    await bootApp(readerOn());
    const content = $('#content');
    let top = 0;
    const setter = vi.fn((v: number) => (top = v));
    Object.defineProperty(content, 'scrollTop', { configurable: true, get: () => top, set: setter });
    const sel = $<HTMLSelectElement>('#setting-lang');
    sel.value = 'es';
    sel.dispatchEvent(new Event('change'));
    await vi.advanceTimersByTimeAsync(10);
    expect(setter).not.toHaveBeenCalled();
    top = 120;
    sel.value = 'pt';
    sel.dispatchEvent(new Event('change'));
    expect(setter).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(0);
    expect(setter).toHaveBeenCalledWith(120);
  });

  it('language change on the welcome screen leaves the welcome content (nothing to re-render) and localizes it', async () => {
    await bootApp();
    const sel = $<HTMLSelectElement>('#setting-lang');
    sel.value = 'es';
    sel.dispatchEvent(new Event('change'));
    expect($('#content .welcome')).not.toBeNull();
    expect($('#content .welcome-text').textContent).toBe(t('welcomeBody', 'es'));
  });
});

describe('app.ts chapter-nav viewport clamping', () => {
  const rectFor = (rect: Partial<DOMRect>) =>
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this.classList.contains('chapter-nav-list')) return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0, ...rect } as DOMRect;
      return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 } as DOMRect;
    });
  const run = async (rect: Partial<DOMRect>) => {
    const list = $('.chapter-nav-list');
    list.style.transform = 'translateX(999px)';
    list.style.maxHeight = '1px';
    rectFor(rect);
    $('.chapter-nav-btn').click();
    return list;
  };
  beforeEach(async () => {
    await bootApp({ hash: '#/tipitaka/dhammasangani/mula/0', waitFor: () => expect($('#chapter-nav').hidden).toBe(false) });
  });

  it('left overflow is shifted right to an 8px margin; height limited to viewport - top - 8', async () => {
    const l = await run({ left: -20, right: 200, top: 100, width: 220 });
    expect(l.style.transform).toBe('translateX(28px)');
    expect(l.style.maxHeight).toBe('660px');
  });

  it('shift is rounded', async () => {
    const l = await run({ left: -20.6, right: 200, top: 100, width: 220 });
    expect(l.style.transform).toBe('translateX(29px)');
  });

  it('right overflow is shifted left', async () => {
    const l = await run({ left: 900, right: 1100, top: 100, width: 200 });
    expect(l.style.transform).toBe('translateX(-84px)');
  });

  it('a list wider than the viewport is aligned to the left margin', async () => {
    const l = await run({ left: 10, right: 1100, top: 100, width: 1090 });
    expect(l.style.transform).toBe('translateX(-2px)');
  });

  it('a list that fits is not shifted (previous inline transform is cleared)', async () => {
    const l = await run({ left: 100, right: 300, top: 100, width: 200 });
    expect(l.style.transform).toBe('');
    expect(l.style.maxHeight).toBe('660px');
  });

  it('maxHeight needs at least 80px; exactly 80 is applied; 79 is not', async () => {
    let l = await run({ left: 100, right: 300, top: 680, width: 200 });
    expect(l.style.maxHeight).toBe('80px');
    $('.chapter-nav-btn').click();
    l = await run({ left: 100, right: 300, top: 681, width: 200 });
    expect(l.style.maxHeight).toBe('');
  });

  it('on phones (<=600px) 68px is reserved at the bottom', async () => {
    setWidth(600);
    const l = await run({ left: 100, right: 300, top: 100, width: 200 });
    expect(l.style.maxHeight).toBe('600px');
  });

  it('just above 600px the reserve is 8px', async () => {
    setWidth(601);
    const l = await run({ left: 100, right: 300, top: 100, width: 200 });
    expect(l.style.maxHeight).toBe('660px');
  });

  it('zero viewport width or height skips the respective adjustments; zero-width lists are ignored', async () => {
    setWidth(0);
    let l = await run({ left: -50, right: 200, top: 100, width: 250 });
    expect([l.style.transform, l.style.maxHeight]).toEqual(['', '']);
    $('.chapter-nav-btn').click();
    setWidth(1024);
    setHeight(0);
    l = await run({ left: -50, right: 200, top: 100, width: 250 });
    expect(l.style.transform).toBe('translateX(58px)');
    expect(l.style.maxHeight).toBe('');
    $('.chapter-nav-btn').click();
    setHeight(768);
    l = await run({ left: -50, right: 200, top: 100, width: 0 });
    expect([l.style.transform, l.style.maxHeight]).toEqual(['', '']);
  });

  it('closing resets nothing but hides; document click closeChapterNav tolerates a missing list, button or nav', async () => {
    const nav = $('#chapter-nav');
    const btn = $('.chapter-nav-btn');
    const list = $('.chapter-nav-list');
    btn.click();
    expect(list.hidden).toBe(false);
    // list missing: only the button state is reset
    list.parentElement!.removeChild(list);
    document.body.click();
    expect([btn.classList.contains('open'), btn.getAttribute('aria-expanded')]).toEqual([false, 'false']);
    nav.appendChild(list);
    // button missing: list is hidden
    btn.parentElement!.removeChild(btn);
    list.hidden = false;
    document.body.click();
    expect(list.hidden).toBe(true);
    nav.appendChild(btn);
    // nav detached: nothing is touched
    list.hidden = false;
    btn.classList.add('open');
    nav.parentElement!.removeChild(nav);
    document.body.click();
    expect(list.hidden).toBe(false);
    expect(btn.classList.contains('open')).toBe(true);
  });

  it('empty chapter nav at the welcome screen survives outside clicks', async () => {
    await bootApp();
    document.body.click();
    expect($('#chapter-nav').innerHTML).toBe('');
  });
});

describe('app.ts icon rail, side panel and resizer', () => {
  afterEach(async () => {
    // a collapse schedules a 160ms timer on the shared <html>; let it fire before the next boot
    vi.useRealTimers();
    await new Promise((r) => setTimeout(r, 170));
  });
  const panelRect = (w: number) => vi.spyOn($('#side-panel'), 'getBoundingClientRect').mockReturnValue({ width: w } as DOMRect);
  const root = () => document.documentElement.style;

  it('works at the default width when the browser refuses storage', async () => {
    const refuse = (): never => { throw new DOMException('refused', 'SecurityError'); };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
    await bootApp();
    panelRect(260);
    $('#panel-collapse').click();
    expect($('#side-panel').classList.contains('collapsed')).toBe(true);
    $('#panel-collapse').click();
    expect($('#side-panel').classList.contains('collapsed')).toBe(false);
  });

  it('initial panelW: at least 120 px', async () => {
    await bootApp({ storage: { panelW: '300' } });
    expect(root().getPropertyValue('--panel-w')).toBe('300px');
    await bootApp({ storage: { panelW: '119' } });
    expect(root().getPropertyValue('--panel-w')).toBe('120px');
    root().removeProperty('--panel-w');
    await bootApp({ storage: { panelW: 'wide' } });
    expect(root().getPropertyValue('--panel-w')).toBe(''); // the stylesheet's own width
  });

  it('clicking the active rail button collapses, stores rounded width and zeroes --panel-w after 160ms; collapse button re-expands with the saved width', async () => {
    vi.useFakeTimers();
    await bootApp();
    panelRect(260.4);
    $('.rail-btn.active').click();
    expect($('#side-panel').classList.contains('collapsed')).toBe(true);
    expect($('#panel-collapse').textContent).toBe('›');
    expect(localStorage.getItem('panelW')).toBe('260');
    await vi.advanceTimersByTimeAsync(159);
    expect(root().getPropertyValue('--panel-w')).not.toBe('0px');
    await vi.advanceTimersByTimeAsync(1);
    expect(root().getPropertyValue('--panel-w')).toBe('0px');
    $('#panel-collapse').click();
    expect($('#side-panel').classList.contains('collapsed')).toBe(false);
    expect($('#panel-collapse').textContent).toBe('‹');
    expect(root().getPropertyValue('--panel-w')).toBe('260px');
    $('#panel-collapse').click();
    expect($('#side-panel').classList.contains('collapsed')).toBe(true);
  });

  it('expand uses the default width when nothing is saved and at least 120px when the saved width is smaller', async () => {
    await bootApp();
    panelRect(0);
    $('#panel-collapse').click();
    $('#panel-collapse').click();
    expect(root().getPropertyValue('--panel-w')).toBe('');
    localStorage.setItem('panelW', '50');
    $('#panel-collapse').click();
    $('#panel-collapse').click();
    expect(root().getPropertyValue('--panel-w')).toBe('120px');
  });

  it('a zero rendered width is not saved', async () => {
    await bootApp();
    panelRect(0);
    $('#panel-collapse').click();
    expect(localStorage.getItem('panelW')).toBeNull();
  });

  it('expanding within 160ms cancels the pending zeroing; external expansion also prevents zeroing', async () => {
    vi.useFakeTimers();
    await bootApp();
    panelRect(250);
    $('#panel-collapse').click();
    $('#panel-collapse').click();
    await vi.advanceTimersByTimeAsync(500);
    expect(root().getPropertyValue('--panel-w')).toBe('250px');
    $('#panel-collapse').click();
    $('#side-panel').classList.remove('collapsed');
    await vi.advanceTimersByTimeAsync(500);
    expect(root().getPropertyValue('--panel-w')).not.toBe('0px');
  });

  it('a second collapse while the timer is pending restarts it (single zeroing)', async () => {
    vi.useFakeTimers();
    await bootApp();
    panelRect(250);
    $('#panel-collapse').click();
    await vi.advanceTimersByTimeAsync(100);
    $('#side-panel').classList.remove('collapsed');
    $('#panel-collapse').click(); // collapse again -> clears + restarts timer
    await vi.advanceTimersByTimeAsync(100);
    expect(root().getPropertyValue('--panel-w')).not.toBe('0px');
    await vi.advanceTimersByTimeAsync(60);
    expect(root().getPropertyValue('--panel-w')).toBe('0px');
  });

  it('the close button collapses an open panel and is a no-op on a collapsed one', async () => {
    await bootApp();
    panelRect(260);
    $('#side-panel-close').click();
    expect($('#side-panel').classList.contains('collapsed')).toBe(true);
    expect(localStorage.getItem('panelW')).toBe('260');
    panelRect(300);
    $('#side-panel-close').click();
    expect(localStorage.getItem('panelW')).toBe('260');
  });

  it('missing close button is tolerated', async () => {
    await bootApp({ html: indexHtml.replace('id="side-panel-close"', 'id="x-close"') });
    expect($('#side-panel').classList.contains('collapsed')).toBe(false);
  });

  it('clicking another rail button switches panels, marks the rail and rewrites the hash (with the open text)', async () => {
    await bootApp(readerOn());
    $('.rail-btn[data-panel="history"]').click();
    expect($('#panel-history').classList.contains('active')).toBe(true);
    expect($('#panel-tipitaka').classList.contains('active')).toBe(false);
    expect($$('.rail-btn.active').map((b) => b.dataset.panel)).toEqual(['history']);
    await waitUntil(() => expect(location.hash).toBe('#/history/dhammasangani/mula/0'));
  });

  it('switching panel without a text open gives a bare panel hash; empty data-panel button is ignored', async () => {
    await bootApp({ html: indexHtml.replace('</nav>', '<button class="rail-btn" id="blank" data-panel="">x</button></nav>') });
    $('#blank').click();
    expect($('.rail-btn.active').dataset.panel).toBe('tipitaka');
    $('.rail-btn[data-panel="settings"]').click();
    await waitUntil(() => expect(location.hash).toBe('#/settings'));
  });

  it('hash falls back to #/tipitaka when no rail button is active or its data-panel is empty', async () => {
    await bootApp(readerOn());
    $$('.rail-btn').forEach((b) => b.classList.remove('active'));
    openWorkByTree('dhammasangani', 'attha');
    await waitUntil(() => expect(location.hash).toBe('#/tipitaka/dhammasangani/attha/0'));
    const active = $('.rail-btn[data-panel="tipitaka"]');
    active.classList.add('active');
    active.dataset.panel = '';
    openWorkByTree('dhammasangani', 'mula');
    await waitUntil(() => expect(location.hash).toBe('#/tipitaka/dhammasangani/mula/0'));
  });

  it('SRS rail: collapses side panel, shows the full-screen reader overlay, hides reader chrome; other panels restore it', async () => {
    await bootApp(readerOn());
    $('.rail-btn[data-panel="srs"]').click();
    expect($('#side-panel').classList.contains('collapsed')).toBe(true);
    expect($('#reader-header').style.display).toBe('none');
    expect($('#content').style.display).toBe('none');
    expect($('#toc-nav').style.display).toBe('none');
    expect($('#reader-srs').style.display).toBe('flex');
    expect($('#panel-srs').classList.contains('active')).toBe(true);
    await waitUntil(() => expect(location.hash).toBe('#/srs'));
    expect($('#srs-mnemonic-main').style.display).toBe('flex');
    // switching to srs again while already collapsed does not store a width twice
    $('.rail-btn[data-panel="history"]').click();
    expect($('#side-panel').classList.contains('collapsed')).toBe(false);
    expect($('#reader-header').style.display).toBe('');
    expect($('#content').style.display).toBe('');
    expect($('#toc-nav').style.display).toBe('');
    expect($('#reader-srs').style.display).toBe('none');
  });

  it('with a dossier open, leaving SRS keeps the TOC bar hidden', async () => {
    await bootApp({ hash: '#/dossier/sukkhavipassaka', waitFor: () => expect($('#chapter-nav').hidden).toBe(false) });
    $('.rail-btn[data-panel="history"]').click();
    expect($('#toc-nav').style.display).toBe('none');
    await waitUntil(() => expect(location.hash).toBe('#/dossier/sukkhavipassaka'));
  });

  it('SRS hash with a dossier open stays on the SRS route', async () => {
    await bootApp({ hash: '#/dossier/sukkhavipassaka', waitFor: () => expect($('#chapter-nav').hidden).toBe(false) });
    $('.rail-btn[data-panel="srs"]').click();
    await waitUntil(() => expect(location.hash).toBe('#/srs'));
  });

  it('on phones the newly active rail button is scrolled into view; on desktop it is not; missing scrollIntoView is tolerated', async () => {
    await bootApp({ width: 800 });
    const spy = vi.fn();
    Element.prototype.scrollIntoView = spy;
    $('.rail-btn[data-panel="settings"]').click();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    expect(spy.mock.instances[0]).toBe($('.rail-btn[data-panel="settings"]'));
    delete (Element.prototype as any).scrollIntoView;
    $('.rail-btn[data-panel="history"]').click();
    expect($('.rail-btn.active').dataset.panel).toBe('history');
    setWidth(1024);
    Element.prototype.scrollIntoView = spy;
    spy.mockClear();
    $('.rail-btn[data-panel="search"]').click();
    expect(spy).not.toHaveBeenCalled();
  });

  it('export panel selects the open work (change event) and does nothing when it is already selected, unknown or missing', async () => {
    await bootApp(readerOn());
    const sel = $<HTMLSelectElement>('#export-work');
    const onChange = vi.fn();
    sel.addEventListener('change', onChange);
    $('.rail-btn[data-panel="export"]').click();
    expect(sel.value).toBe('dhammasangani');
    expect(onChange).toHaveBeenCalledTimes(1);
    $('.rail-btn[data-panel="history"]').click();
    $('.rail-btn[data-panel="export"]').click();
    expect(onChange).toHaveBeenCalledTimes(1);
    // work not present in the selector
    $('.rail-btn[data-panel="history"]').click();
    sel.querySelector('option[value="dhammasangani"]')!.parentElement!.removeChild(sel.querySelector('option[value="dhammasangani"]')!);
    sel.value = 'all_works';
    $('.rail-btn[data-panel="export"]').click();
    expect(sel.value).toBe('all_works');
    expect(onChange).toHaveBeenCalledTimes(1);
    // selector missing
    $('.rail-btn[data-panel="history"]').click();
    sel.parentElement!.removeChild(sel);
    $('.rail-btn[data-panel="export"]').click();
    expect($('#panel-export').classList.contains('active')).toBe(true);
  });

  it('export panel without an open work leaves the selector alone', async () => {
    await bootApp();
    $('.rail-btn[data-panel="export"]').click();
    expect($<HTMLSelectElement>('#export-work').value).toBe('all_works');
  });

  describe('resizer', () => {
    const down = (x: number) => {
      const e = new MouseEvent('mousedown', { clientX: x, bubbles: true, cancelable: true });
      $('#panel-resizer').dispatchEvent(e);
      return e;
    };
    const move = (x: number) => document.dispatchEvent(new MouseEvent('mousemove', { clientX: x, bubbles: true }));
    const up = () => document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));

    it('mousedown starts a drag (cursor, no text selection, default prevented); moves resize within [0,450]', async () => {
      await bootApp();
      panelRect(260);
      const e = down(260);
      expect(e.defaultPrevented).toBe(true);
      expect(document.body.style.cursor).toBe('col-resize');
      expect(document.body.style.userSelect).toBe('none');
      move(360);
      expect(root().getPropertyValue('--panel-w')).toBe('360px');
      expect($('#side-panel').classList.contains('collapsed')).toBe(false);
      expect($('#panel-collapse').textContent).toBe('‹');
      move(900);
      expect(root().getPropertyValue('--panel-w')).toBe('450px');
      move(20);
      expect(root().getPropertyValue('--panel-w')).toBe('0px');
      expect($('#side-panel').classList.contains('collapsed')).toBe(true);
      expect($('#panel-collapse').textContent).toBe('›');
    });

    it('widths below 60px snap to 0 (59 -> 0) while 60 is kept', async () => {
      await bootApp();
      panelRect(0);
      down(0);
      move(59);
      expect(root().getPropertyValue('--panel-w')).toBe('0px');
      move(60);
      expect(root().getPropertyValue('--panel-w')).toBe('60px');
      expect($('#side-panel').classList.contains('collapsed')).toBe(false);
      move(-300);
      expect(root().getPropertyValue('--panel-w')).toBe('0px');
    });

    it('the maximum shrinks with the window: min(450, innerWidth - 120)', async () => {
      await bootApp();
      panelRect(100);
      setWidth(400);
      down(100);
      move(600);
      expect(root().getPropertyValue('--panel-w')).toBe('280px');
    });

    it('mousemove/mouseup without a drag do nothing', async () => {
      await bootApp();
      root().setProperty('--panel-w', '111px');
      move(300);
      up();
      expect(root().getPropertyValue('--panel-w')).toBe('111px');
      expect(localStorage.getItem('panelW')).toBeNull();
    });

    it('mouseup ends the drag, restores body styles and stores the final width when >= 120 (rounded)', async () => {
      await bootApp();
      panelRect(260);
      down(260);
      panelRect(333.6);
      up();
      expect(document.body.style.cursor).toBe('');
      expect(document.body.style.userSelect).toBe('');
      expect(localStorage.getItem('panelW')).toBe('334');
      root().setProperty('--panel-w', '1px');
      move(500);
      expect(root().getPropertyValue('--panel-w')).toBe('1px');
    });

    it('a final width below 120 is not stored', async () => {
      await bootApp();
      panelRect(260);
      down(260);
      panelRect(119);
      up();
      expect(localStorage.getItem('panelW')).toBeNull();
    });

    it('starting a drag cancels the pending collapse zeroing', async () => {
      vi.useFakeTimers();
      await bootApp();
      panelRect(250);
      $('#panel-collapse').click();
      down(250);
      move(400);
      await vi.advanceTimersByTimeAsync(500);
      expect(root().getPropertyValue('--panel-w')).toBe('400px');
    });
  });
});

describe('app.ts SRS navigation', () => {
  const disp = (id: string) => $(`#${id}`).style.display;

  it('tab clicks activate Abhi-Saṅgaha Mnemonic Lab, set aria-selected, update hash and collapse the side panel', async () => {
    await bootApp();
    $('.rail-btn[data-panel="srs"]').click();
    $('#panel-collapse').click();
    $<HTMLButtonElement>('.srs-tab-btn[data-srs-mode="mnemonic"]').click();
    expect(disp('srs-mnemonic-main')).toBe('flex');
    expect($$('.srs-tab-btn').map((b) => [b.dataset.srsMode, b.classList.contains('active'), b.getAttribute('aria-selected')])).toEqual([
      ['mnemonic', true, 'true'],
    ]);
    expect($$('.srs-menu-item').map((b) => b.classList.contains('active'))).toEqual([true]);
    expect($$('.srs-menu-item').every((b) => !b.hasAttribute('aria-selected'))).toBe(true);
    expect(location.hash).toBe('#/srs/mnemonic');
    expect($('#side-panel').classList.contains('collapsed')).toBe(true);
    $<HTMLButtonElement>('.srs-menu-item[data-srs-mode="mnemonic"]').click();
    expect(disp('srs-mnemonic-main')).toBe('flex');
    expect(location.hash).toBe('#/srs/mnemonic');
  });

  it('a button without data-srs-mode still routes to Abhi-Saṅgaha Mnemonic Lab', async () => {
    await bootApp({
      html: indexHtml.replace(
        '<button class="srs-menu-item active" data-srs-mode="mnemonic">',
        '<button class="srs-menu-item" id="nomode" aria-selected="true"></button><button class="srs-menu-item active" data-srs-mode="mnemonic">'
      ),
    });
    $('#nomode').click();
    expect(disp('srs-mnemonic-main')).toBe('flex');
    expect($('#nomode').getAttribute('aria-selected')).toBe('false');
    expect(location.hash).toBe('#/srs/mnemonic');
  });

  it('boots straight into the mnemonic view at start-up', async () => {
    await bootApp();
    expect(disp('srs-mnemonic-main')).toBe('flex');
    expect(document.querySelector('#srs-full-body')).toBeNull();
    expect(document.querySelector('#srs-abhidhamma-main')).toBeNull();
  });

  it('routes: #/srs/abhidhamma, #/tools/mnemonic, #/srs/mnemonic and #/srs open the full-screen Abhi-Saṅgaha Lab (hash untouched)', async () => {
    await bootApp({ hash: '#/srs/abhidhamma' });
    expect($('#panel-srs').classList.contains('active')).toBe(true);
    expect($('#reader-srs').style.display).toBe('flex');
    expect(disp('srs-mnemonic-main')).toBe('flex');
    expect($('.rail-btn.active').dataset.panel).toBe('srs');
    expect(location.hash).toBe('#/srs/abhidhamma');
    await bootApp({ hash: '#/tools/mnemonic' });
    expect(disp('srs-mnemonic-main')).toBe('flex');
    expect(location.hash).toBe('#/tools/mnemonic');
    await bootApp({ hash: '#/srs/mnemonic' });
    expect(disp('srs-mnemonic-main')).toBe('flex');
    await bootApp({ hash: '#/srs' });
    expect(disp('srs-mnemonic-main')).toBe('flex');
  });

  it('SRS hash changes always re-apply the mnemonic view even if the SRS rail is already active', async () => {
    await bootApp({ hash: '#/srs' });
    history.replaceState(null, '', '#/srs/abhidhamma');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(disp('srs-mnemonic-main')).toBe('flex');
    history.replaceState(null, '', '#/srs/mnemonic');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(disp('srs-mnemonic-main')).toBe('flex');
    history.replaceState(null, '', '#/srs');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(disp('srs-mnemonic-main')).toBe('flex');
  });

  it('works when the mnemonic mount point is absent', async () => {
    await bootApp({
      html: indexHtml.replace('id="srs-mnemonic-main"', 'id="gone-m"'),
    });
    $<HTMLButtonElement>('.srs-tab-btn[data-srs-mode="mnemonic"]').click();
    expect(location.hash).toBe('#/srs/mnemonic');
  });

  it('lazily creates the mnemonic view when it was not created at start-up', async () => {
    const real = document.getElementById.bind(document);
    const seen = new Set<string>();
    await bootApp({
      beforeImport: () => {
        vi.spyOn(document, 'getElementById').mockImplementation((id: string) => {
          if (id === 'srs-mnemonic-main' && !seen.has(id)) {
            seen.add(id);
            return null;
          }
          return real(id);
        });
      },
    });
    expect($('#srs-mnemonic-main').children.length).toBeGreaterThan(0);
    $<HTMLButtonElement>('.srs-tab-btn[data-srs-mode="mnemonic"]').click();
    await waitUntil(() => expect($('#srs-mnemonic-main').children.length).toBeGreaterThan(0));
  });

  it('with the mount present at start-up, the view exists before any tab is clicked', async () => {
    await bootApp();
    await waitUntil(() => expect($('#srs-mnemonic-main').children.length).toBeGreaterThan(0));
  });

  it('language change propagates to the Mnemonic Lab view', async () => {
    await bootApp();
    const { MnemonicLabUI } = await import('../../src/mnemonic-lab/ui.js');
    const m = vi.spyOn(MnemonicLabUI.prototype, 'setLang');
    const sel = $<HTMLSelectElement>('#setting-lang');
    sel.value = 'es';
    sel.dispatchEvent(new Event('change'));
    expect(m).toHaveBeenCalledWith('es');
  });
});

describe('app.ts settings panel', () => {
  it.each([
    [undefined, 'es', 'en+es'],
    [null, 'es', 'en+es'],
    ['en+pt', 'es', 'en+es'],
    ['pt', 'es', 'es'],
    ['en', 'es', 'en'],
    ['en+es', 'es', 'en+es'],
    ['es', 'es', 'es'],
    ['en+es', 'pt', 'en+pt'],
    ['es', 'pt', 'pt'],
    ['en+pt', 'pt', 'en+pt'],
    ['pt', 'pt', 'pt'],
    ['en', 'pt', 'en'],
    ['en+es', 'en', 'en+es'],
    ['pt', 'en', 'pt'],
  ])('language switch: commentaryMode %s + target %s -> %s', async (mode, target, expected) => {
    await bootApp({ storage: settingsOf({ translationLang: target === 'es' ? 'pt' : 'es', commentaryMode: mode === undefined ? undefined : mode }) });
    const evt = vi.fn();
    window.addEventListener('languageChanged', evt);
    const sel = $<HTMLSelectElement>('#setting-lang');
    sel.value = target;
    sel.dispatchEvent(new Event('change'));
    const s = stored();
    expect(s.translationLang).toBe(target);
    expect(s.uiLang).toBe(target);
    if (mode === undefined || mode === null) {
      expect(s.commentaryMode).toBe(target === 'es' ? 'en+es' : 'en+pt');
    } else {
      expect(s.commentaryMode).toBe(expected);
    }
    expect(evt).toHaveBeenCalledTimes(1);
    window.removeEventListener('languageChanged', evt);
  });

  it('language switch re-renders the open text, UI strings, document lang, tree, history, bookmarks and export panel', async () => {
    await bootApp(readerOn());
    const sel = $<HTMLSelectElement>('#setting-lang');
    sel.value = 'pt';
    sel.dispatchEvent(new Event('change'));
    expect(document.documentElement.lang).toBe('pt');
    expect($('#content .seg[data-seg-id="2"] .translation-line').textContent).toBe('Portugues 2');
    expect($('#tree .group-title').textContent).toBe(t('groupTitle_abhidhamma', 'pt'));
    expect($('#breadcrumb').textContent).toBe(`${t('groupTitle_abhidhamma', 'pt')} › Dhammasaṅgaṇī`);
    expect($('#bookmark-list').textContent).toBe(t('emptyBookmarks', 'pt'));
    expect($('#history-list .side-item').textContent).toBe(`Dhammasaṅgaṇī — Mūla`);
    expect($('#export-panel-body label, #export-panel-body .export-label, #export-panel-body').textContent).toContain(t('exportWork', 'pt'));
    expect($('.node-label.leaf-active').dataset.partKey).toBe('mula');
    expect($('#label-show-pali').textContent).toBe(t('settingShowPali', 'pt'));
    expect($<HTMLSelectElement>('#setting-lang').value).toBe('pt');
  });

  it('refreshes the debate toggle label according to the box state', async () => {
    await bootApp();
    const btn = $('#btn-toggle-interlocutor');
    const box = $('#interlocutor-container');
    const sel = $<HTMLSelectElement>('#setting-lang');
    sel.value = 'es';
    sel.dispatchEvent(new Event('change'));
    expect(btn.textContent).toBe(t('debate_btn_open', 'es'));
    box.style.display = 'block';
    sel.value = 'pt';
    sel.dispatchEvent(new Event('change'));
    expect(btn.textContent).toBe(t('debate_btn_close', 'pt'));
  });

  it('works without welcome text, debate widgets and export body', async () => {
    await bootApp();
    $('#content').innerHTML = '<p>no welcome</p>';
    $('#btn-toggle-interlocutor').id = 'gone-btn';
    $('#export-panel-body').id = 'gone-export';
    const sel = $<HTMLSelectElement>('#setting-lang');
    sel.value = 'es';
    sel.dispatchEvent(new Event('change'));
    expect($('#content').innerHTML).toBe('<p>no welcome</p>');
    expect($('#tree .group-title').textContent).toBe(t('groupTitle_abhidhamma', 'es'));
    expect($('#gone-export').innerHTML).not.toBe('');
  });

  it('font size buttons step by 1 within [12, 28] and update --font-scale', async () => {
    await bootApp({ storage: settingsOf({ fontSize: 27 }) });
    $('#font-inc').click();
    expect(stored().fontSize).toBe(28);
    expect(document.documentElement.style.getPropertyValue('--font-scale')).toBe(String(28 / 17));
    $('#font-inc').click();
    expect(stored().fontSize).toBe(28);
    await bootApp({ storage: settingsOf({ fontSize: 13 }) });
    $('#font-dec').click();
    expect(stored().fontSize).toBe(12);
    expect(document.documentElement.style.getPropertyValue('--font-scale')).toBe(String(12 / 17));
    $('#font-dec').click();
    expect(stored().fontSize).toBe(12);
  });

  it.each([['with an open text', true], ['without one', false]])('plain texts, %s: hiding one line keeps or brings back the other', async (_n, open) => {
    await bootApp(open ? readerOn() : {});
    const p = $<HTMLInputElement>('#setting-show-pali');
    const tr = $<HTMLInputElement>('#setting-show-translation');
    const toggle = (box: HTMLInputElement, on: boolean) => {
      box.checked = on;
      box.dispatchEvent(new Event('change'));
      const { showPali, showTranslation } = stored();
      expect([p.checked, tr.checked]).toEqual([showPali, showTranslation]);
      for (const seg of $$('.seg')) {
        expect([seg.classList.contains('no-pali'), seg.classList.contains('no-translation')]).toEqual([!showPali, !showTranslation]);
      }
      return [showPali, showTranslation];
    };
    expect(toggle(p, false)).toEqual([false, true]);
    expect(toggle(tr, false)).toEqual([true, false]);
    expect(toggle(p, false)).toEqual([false, true]);
    expect(toggle(p, true)).toEqual([true, true]);
    expect(toggle(tr, false)).toEqual([true, false]);
    expect(toggle(tr, true)).toEqual([true, true]);
  });

  describe('commentary checkboxes derive the version', () => {
    const open = (storage: Record<string, unknown>, work = 'the-buddhas-path') =>
      bootApp({ storage: settingsOf(storage), hash: `#/tipitaka/${work}/texto/0`, waitFor: () => expect($$('#content .seg').length).toBeGreaterThan(0) });
    const set = (pali: boolean, transl: boolean, fire: 'pali' | 'transl') => {
      const p = $<HTMLInputElement>('#setting-show-pali');
      const tr = $<HTMLInputElement>('#setting-show-translation');
      p.checked = pali;
      tr.checked = transl;
      (fire === 'pali' ? p : tr).dispatchEvent(new Event('change'));
    };
    const active = () => $$('#part-tabs .version-tab.active').map((b) => b.dataset.versionMode);

    it.each([
      ['pt', 'en+pt', false, true, 'pali', 'pt'],
      ['pt', 'en+pt', true, false, 'transl', 'en'],
      ['es', 'en+es', false, true, 'pali', 'es'],
      ['es', 'en+es', true, false, 'transl', 'en'],
      ['es', 'en', true, true, 'transl', 'en+es'],
      ['pt', 'en', true, true, 'transl', 'en+pt'],
      ['pt', 'es', true, true, 'transl', 'en+es'],
      ['pt', 'en+es', true, true, 'pali', 'en+es'],
    ])('lang %s mode %s, pali=%s transl=%s changed=%s -> %s', async (lang, mode, p, tr, fire, expected) => {
      await open({ translationLang: lang, commentaryMode: mode });
      set(p as boolean, tr as boolean, fire as any);
      expect(stored().commentaryMode).toBe(expected);
      expect(active()).toEqual([expected]);
    });

    it('both unchecked: the box that was NOT just toggled is re-checked (pali toggled -> translation forced on)', async () => {
      await open({ translationLang: 'pt', commentaryMode: 'en+pt' });
      set(false, false, 'pali');
      expect(stored().commentaryMode).toBe('pt');
      expect($<HTMLInputElement>('#setting-show-translation').checked).toBe(true);
      expect($<HTMLInputElement>('#setting-show-pali').checked).toBe(false);
    });

    it('both unchecked: translation toggled -> Pāli/original forced on', async () => {
      await open({ translationLang: 'pt', commentaryMode: 'en+pt' });
      set(false, false, 'transl');
      expect(stored().commentaryMode).toBe('en');
      expect($<HTMLInputElement>('#setting-show-pali').checked).toBe(true);
      expect($<HTMLInputElement>('#setting-show-translation').checked).toBe(false);
    });

    it('works without Spanish always target Portuguese, even when the UI language is Spanish', async () => {
      await open({ translationLang: 'es', commentaryMode: 'es' }, 'bilingual-comm');
      set(true, true, 'transl');
      expect(stored().commentaryMode).toBe('en+pt');
      set(false, true, 'pali');
      expect(stored().commentaryMode).toBe('pt');
    });

    it('re-renders content and chapter navigation for the new mode', async () => {
      await open({ translationLang: 'pt', commentaryMode: 'en+pt' });
      set(true, false, 'transl');
      expect($('.seg[data-seg-id="2"]').classList.contains('no-translation')).toBe(true);
      expect($$('#chapter-nav .chap-text')[0]!.textContent).toBe('Preface');
    });
  });
});

describe('app.ts search panel and routing', () => {
  it('a search result says which text it is from, and opens its chunk and segment', async () => {
    const files = searchIndexFiles([
      { words: 'citta', workId: 'dhammasangani', partKey: 'mula', chunk: 1, segId: 12, snippet: 'citta one' },
      { words: 'citta', workId: 'dhammasangani', partKey: 'mula', chunk: 0, segId: 2, snippet: 'citta two' },
      { words: 'citta', workId: 'removed-work', partKey: 'mula', snippet: 'citta three' },
    ]);
    await bootApp({ router: (u) => searchResponse(u, files) });
    const input = $<HTMLInputElement>('#search-input');
    input.value = 'citta';
    input.dispatchEvent(new Event('input'));
    await waitUntil(() => expect($$('#search-results .side-item')).toHaveLength(3));
    expect($$('#search-results .meta').map((m) => m.textContent)).toEqual(['Dhammasaṅgaṇī — Mūla', 'Dhammasaṅgaṇī — Mūla', 'removed-work']);
    $$('#search-results .side-item')[0]!.click();
    await waitUntil(() => expect($('#chunk-indicator').textContent).toBe('2 / 3'));
    await waitUntil(() => expect($('.seg[data-seg-id="12"]').classList.contains('seg-flash')).toBe(true));
    $$('#search-results .side-item')[1]!.click();
    await waitUntil(() => expect($('#chunk-indicator').textContent).toBe('1 / 3'));
  });

  const hashTo = (h: string) => {
    history.replaceState(null, '', h);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  };

  it('empty hash and bare "#/" are ignored on hashchange and give the welcome page at start', async () => {
    await bootApp(readerOn());
    hashTo('#');
    hashTo('#/');
    await new Promise((r) => setTimeout(r, 20));
    expect($$('#content .seg')).toHaveLength(2);
    await bootApp({ hash: '#/' });
    expect($('#content .welcome')).not.toBeNull();
  });

  it('a lone "dossier" segment and unknown first tokens are treated as plain routes', async () => {
    await bootApp({ hash: '#/dossier' });
    expect($('#content .welcome')).not.toBeNull();
    expect($('#panel-tipitaka').classList.contains('active')).toBe(true);
    await bootApp({ hash: '#/foo/bar/baz' });
    await vi.waitFor(() => expect(JSON.stringify((console.warn as any).mock.calls)).toContain('obra desconhecida: foo'));
  });

  it('query: bad seg / p values are ignored, q fills the search or dictionary box', async () => {
    await bootApp({ hash: '#/search?q=citta' });
    expect($('#panel-search').classList.contains('active')).toBe(true);
    expect($<HTMLInputElement>('#search-input').value).toBe('citta');
    // another link to the same panel searches again; the same word, or none, leaves the box alone
    const typed = vi.fn();
    $('#search-input').addEventListener('input', typed);
    hashTo('#/search?q=dhamma');
    expect($<HTMLInputElement>('#search-input').value).toBe('dhamma');
    hashTo('#/search?q=dhamma&x=1');
    hashTo('#/search');
    expect($<HTMLInputElement>('#search-input').value).toBe('dhamma');
    expect(typed).toHaveBeenCalledTimes(1);
    hashTo('#/dictionary?q=rūpa');
    expect($<HTMLInputElement>('#dict-search').value).toBe('rūpa');
    expect($<HTMLInputElement>('#search-input').value).toBe('dhamma');
    await bootApp({ hash: '#/tipitaka/dhammasangani/mula/0?seg=abc', waitFor: () => expect($$('#content .seg')).toHaveLength(2) });
    expect(document.querySelector('.seg-flash')).toBeNull();
    await bootApp({ hash: '#/dossier/sukkhavipassaka?p=zz', waitFor: () => expect(document.querySelector('.dossier-passage-card')).not.toBeNull() });
    expect(document.querySelector('.seg-flash')).toBeNull();
  });

  it('hashchange to another panel switches it without rewriting the hash; same panel does not switch', async () => {
    await bootApp();
    hashTo('#/history');
    expect($('#panel-history').classList.contains('active')).toBe(true);
    expect(location.hash).toBe('#/history');
    const spy = vi.spyOn($('.rail-btn[data-panel="history"]'), 'scrollIntoView');
    hashTo('#/history');
    expect(spy).not.toHaveBeenCalled();
    $$('.rail-btn').forEach((b) => b.classList.remove('active'));
    hashTo('#/settings');
    expect($('.rail-btn.active').dataset.panel).toBe('settings');
  });

  it('hashchange to the open text with ?seg flashes that segment (collapsing the panel on phones); missing segment is ignored; no seg does nothing', async () => {
    await bootApp({ hash: '#/tipitaka/dhammasangani/mula/0', waitFor: () => expect($$('#content .seg')).toHaveLength(2) });
    vi.useFakeTimers();
    hashTo('#/tipitaka/dhammasangani/mula/0?seg=2');
    expect($('.seg[data-seg-id="2"]').classList.contains('seg-flash')).toBe(true);
    expect($('#side-panel').classList.contains('collapsed')).toBe(false);
    await vi.advanceTimersByTimeAsync(1600);
    expect($('.seg[data-seg-id="2"]').classList.contains('seg-flash')).toBe(false);
    hashTo('#/tipitaka/dhammasangani/mula/0?seg=77');
    expect(document.querySelector('.seg-flash')).toBeNull();
    hashTo('#/tipitaka/dhammasangani/mula/0');
    expect(document.querySelector('.seg-flash')).toBeNull();
    setWidth(700);
    hashTo('#/tipitaka/dhammasangani/mula/0?seg=1');
    expect($('#side-panel').classList.contains('collapsed')).toBe(true);
    expect($('.seg[data-seg-id="1"]').classList.contains('seg-flash')).toBe(true);
  });

  it('hashchange to a different chunk loads it with the segment', async () => {
    await bootApp(readerOn());
    hashTo('#/tipitaka/dhammasangani/mula/2?seg=22');
    await waitUntil(() => expect($('#chunk-indicator').textContent).toBe('3 / 3'));
    await waitUntil(() => expect($('.seg[data-seg-id="22"]').classList.contains('seg-flash')).toBe(true));
  });

  it('a panel-only hashchange leaves the open text alone', async () => {
    await bootApp(readerOn());
    hashTo('#/dictionary');
    await new Promise((r) => setTimeout(r, 20));
    expect($('#panel-dictionary').classList.contains('active')).toBe(true);
    expect($$('#content .seg')).toHaveLength(2);
  });
});

describe('app.ts PWA install and offline caching', () => {
  /** Every file of the site can be downloaded. */
  const wholeSite = (u: string) => (/^\.\/(?!data\/)/.test(u) ? new Response('file') : undefined);
  const noGhost = () => {
    const m = JSON.parse(JSON.stringify(MANIFEST));
    delete m.groups.abhidhamma[0].parts.ghost;
    return m;
  };
  const fakeCache = (opts: { cached?: Set<string>; failing?: Set<string>; notOk?: Set<string>; gate?: Promise<void> } = {}) => {
    const matched: string[] = [];
    const put = vi.fn(async () => {});
    const cache = {
      match: vi.fn(async (u: string) => {
        matched.push(u);
        if (opts.gate) await opts.gate;
        return opts.cached?.has(u) ? new Response('c') : undefined;
      }),
      put,
    };
    const other = { match: async () => undefined, put: async () => {} };
    const open = vi.fn(async (name: string) => (name === APP_OFFLINE_CACHE_NAME ? cache : other));
    (window as any).caches = { open, keys: async () => [] };
    return { matched, put, open, cache };
  };
  const promptEvt = (outcome: string) =>
    Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: vi.fn(), userChoice: Promise.resolve({ outcome }) });

  it('install container visibility at start: standalone hides, manual-cache browsers (caches, no beforeinstallprompt) show', async () => {
    (window as any).matchMedia = (q: string) => ({ matches: q.includes('standalone') });
    (window as any).caches = {};
    await bootApp();
    expect($('#pwa-install-container').style.display).toBe('none');
    delete (window as any).matchMedia;
    await bootApp();
    expect($('#pwa-install-container').style.display).toBe('block');
    delete (window as any).caches;
    await bootApp();
    expect($('#pwa-install-container').style.display).toBe('none');
    (navigator as any).standalone = true;
    (window as any).caches = {};
    await bootApp();
    expect($('#pwa-install-container').style.display).toBe('none');
  });

  it('beforeinstallprompt is captured (default prevented) and reveals the container; appinstalled hides it and drops the stored prompt', async () => {
    await bootApp();
    const ev = promptEvt('dismissed');
    window.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect($('#pwa-install-container').style.display).toBe('block');
    expect((window as any).__deferredPwaPrompt).toBe(ev);
    window.dispatchEvent(new Event('appinstalled'));
    expect($('#pwa-install-container').style.display).toBe('none');
    expect((window as any).__deferredPwaPrompt).toBeNull();
  });

  it('install events tolerate a missing container', async () => {
    await bootApp({ html: indexHtml.replace('id="pwa-install-container"', 'id="gone-pwa"') });
    window.dispatchEvent(promptEvt('dismissed'));
    window.dispatchEvent(new Event('appinstalled'));
    expect((window as any).__deferredPwaPrompt).toBeNull();
  });

  it('accepted install hides the container and does not cache; the prompt is consumed', async () => {
    const c = fakeCache();
    await bootApp();
    const ev = promptEvt('accepted');
    window.dispatchEvent(ev);
    $('#btn-install-pwa').click();
    await waitUntil(() => expect($('#pwa-install-container').style.display).toBe('none'));
    expect(ev.prompt).toHaveBeenCalledTimes(1);
    expect(c.matched).not.toContain('./index.html');
    expect(c.put.mock.calls.map((a: any[]) => String(a[0])).filter((u: string) => u.startsWith('./'))).toEqual([]);
    expect((window as any).__deferredPwaPrompt).toBeNull();
  });

  it('accepted install tolerates a missing container', async () => {
    const c = fakeCache();
    await bootApp({ html: indexHtml.replace('id="pwa-install-container"', 'id="gone-pwa"') });
    window.dispatchEvent(promptEvt('accepted'));
    $('#btn-install-pwa').click();
    await vi.waitFor(() => expect((window as any).__deferredPwaPrompt).toBeNull());
    expect(c.matched).not.toContain('./index.html');
    expect(c.put.mock.calls.map((a: any[]) => String(a[0])).filter((u: string) => u.startsWith('./'))).toEqual([]);
  });

  it('a prompt stored before the app loaded is used; dismissed -> falls through to offline caching with progress and final reset', async () => {
    vi.useFakeTimers();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const c = fakeCache({ gate });
    const ev = promptEvt('dismissed');
    const nav = vi.fn();
    Object.defineProperty(navigator, 'storage', { value: { persisted: async () => false, persist: nav }, configurable: true });
    const h = await bootApp({ router: wholeSite, manifest: noGhost(), beforeImport: () => ((window as any).__deferredPwaPrompt = ev) });
    const btn = $<HTMLButtonElement>('#btn-install-pwa');
    const orig = btn.innerHTML;
    btn.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(ev.prompt).toHaveBeenCalledTimes(1);
    expect(btn.disabled).toBe(true);
    await waitUntil(() => expect(c.matched).toContain('./index.html'));
    expect(nav).toHaveBeenCalled();
    release();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(btn.innerHTML).toBe('<span style="font-size: 18px;">✅</span> Offline 100%');
    expect(btn.disabled).toBe(true);
    const files = JSON.parse(JSON.stringify(noGhost())).groups;
    const expectedWorkFiles: string[] = [];
    for (const g of Object.values<any>(files)) for (const w of g) for (const p of Object.values<any>(w.parts)) for (const f of p.files) expectedWorkFiles.push(`./data/works/${w.id}/${f}`);
    expect(expectedWorkFiles.length).toBeGreaterThan(10);
    expect(c.matched.filter((u) => u.startsWith('./data/works/')).sort()).toEqual([...expectedWorkFiles].sort());
    for (const u of ['./', './index.html', './data/manifest.json', './js/app.js', './js/mnemonic-lab/ui.js', './fonts/GentiumBookPlus-Regular.ttf']) expect(c.matched).toContain(u);
    expect(new Set(c.matched).size).toBe(c.matched.length);
    expect(h.calls).toContain('./js/app.js');
    await vi.advanceTimersByTimeAsync(3499);
    expect(btn.disabled).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(btn.disabled).toBe(false);
    expect(btn.innerHTML).toBe(orig);
  });

  it('progress text reports a percentage while batches are in flight', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let calls = 0;
    const c = fakeCache();
    (c.cache.match as any).mockImplementation(async () => {
      calls++;
      if (calls > 6) await gate;
      return undefined;
    });
    await bootApp({ router: wholeSite, manifest: noGhost() });
    window.dispatchEvent(promptEvt('dismissed'));
    const btn = $<HTMLButtonElement>('#btn-install-pwa');
    btn.click();
    await waitUntil(() => expect(btn.innerHTML).toMatch(/^<span style="font-size: 16px;">⏳<\/span> Offline \(\d+%\)$/));
    const pct = Number(/\((\d+)%\)/.exec(btn.innerHTML)![1]);
    expect(pct).toBeGreaterThan(0);
    expect(pct).toBeLessThan(100);
    release();
    await waitUntil(() => expect(btn.innerHTML).toContain('Offline 100%'));
  });

  it('only missing, successfully fetched resources are stored; when some fail, the button does not claim that all is offline', async () => {
    const cached = new Set(['./index.html']);
    const c = fakeCache({ cached });
    await bootApp({
      manifest: noGhost(),
      router: (u) => {
        if (u === './css/style.css') return new Response('x', { status: 404 });
        if (u === './img/logo.png') throw new Error('offline');
        if (u === './js/state.js') return new Response('state-ok');
        return wholeSite(u);
      },
    });
    // no prompt: the click goes straight to caching
    $('#btn-install-pwa').click();
    await waitUntil(() => expect($<HTMLButtonElement>('#btn-install-pwa').innerHTML).toContain(t('offlineIncomplete', 'en')));
    expect(JSON.stringify((console.warn as any).mock.calls)).toContain('./css/style.css');
    const putUrls = c.put.mock.calls.map((x: any[]) => x[0]);
    expect(putUrls).not.toContain('./index.html'); // already cached
    expect(putUrls).not.toContain('./css/style.css'); // 404
    expect(putUrls).not.toContain('./img/logo.png'); // network error
    expect(putUrls).toContain('./js/state.js');
    expect(await (c.put.mock.calls.find((x: any[]) => x[0] === './js/state.js') as any)[1].text()).toBe('state-ok');
    expect(putUrls).toContain('./data/works/dhammasangani/mula__0.json');
  });

  it('parts without a files list do not break the URL list', async () => {
    const c = fakeCache();
    const m = noGhost();
    m.groups.abhidhamma.push({ id: 'nofiles', title: 'No Files', parts: { mula: { label: 'x', count: 1, toc: [] } } });
    await bootApp({ router: wholeSite, manifest: m });
    $('#btn-install-pwa').click();
    await waitUntil(() => expect($<HTMLButtonElement>('#btn-install-pwa').innerHTML).toContain('Offline 100%'));
    expect(c.matched.some((u) => u.includes('nofiles'))).toBe(false);
    expect(c.matched).toContain('./data/works/dhammasangani/mula__0.json');
  });

  it('the search index is stored as well', async () => {
    const c = fakeCache();
    const files = searchIndexFiles([{ words: 'citta' }, { words: 'dhamma' }, { words: 'rūpa' }]);
    await bootApp({ manifest: noGhost(), router: (u) => searchResponse(u, files) ?? wholeSite(u) });
    $('#btn-install-pwa').click();
    await waitUntil(() => expect($('#btn-install-pwa').innerHTML).toContain('Offline 100%'));
    expect(c.matched.filter((u) => u.includes('/search/')).sort()).toEqual(Object.keys(files).map((f) => `./data/search/${f}`).sort());
  });

  it('a malformed manifest part aborts caching and restores the button', async () => {
    const c = fakeCache();
    await bootApp(); // MANIFEST contains a null part
    const btn = $<HTMLButtonElement>('#btn-install-pwa');
    const orig = btn.innerHTML;
    const muts: MutationRecord[] = [];
    new MutationObserver((r) => muts.push(...r)).observe(btn, { attributes: true, attributeFilter: ['disabled'] });
    btn.click();
    await waitUntil(() => expect(btn.textContent).toContain(t('offlineIncomplete', 'en')));
    await vi.waitFor(() => expect(muts).toHaveLength(2), 5000); // disabled on, then restored
    expect(btn.disabled).toBe(false);
    expect(btn.innerHTML).toBe(orig);
    expect(c.matched).toEqual([]);
    expect(c.put.mock.calls.map((a: any[]) => String(a[0])).filter((u: string) => u.startsWith('./'))).toEqual([]);
  });

  it('failure to open the cache restores the button', async () => {
    (window as any).caches = { open: async () => { throw new Error('quota'); } };
    await bootApp({ manifest: noGhost() });
    const btn = $<HTMLButtonElement>('#btn-install-pwa');
    const orig = btn.innerHTML;
    btn.click();
    await waitUntil(() => expect(btn.textContent).toContain(t('offlineIncomplete', 'en')));
    await vi.waitFor(() => expect(btn.disabled).toBe(false), 5000);
    expect(btn.innerHTML).toBe(orig);
  });

  it('without the Cache API clicking install does nothing', async () => {
    await bootApp({ manifest: noGhost() });
    const btn = $<HTMLButtonElement>('#btn-install-pwa');
    const orig = btn.innerHTML;
    btn.click();
    await new Promise((r) => setTimeout(r, 20));
    expect(btn.disabled).toBe(false);
    expect(btn.innerHTML).toBe(orig);
  });

  it('a missing install button is tolerated', async () => {
    await bootApp({ html: indexHtml.replace('id="btn-install-pwa"', 'id="gone-btn-pwa"') });
    expect($('#pwa-install-container')).not.toBeNull();
  });
});

describe('app.ts interlocutor (debate) toggle', () => {
  it('lazy-loads the panel on first open, toggles visibility/aria/label, and never re-initialises', async () => {
    await bootApp();
    const btn = $('#btn-toggle-interlocutor');
    const box = $('#interlocutor-container');
    expect(box.style.display).toBe('none');
    btn.click();
    expect(btn.textContent).toBe(t('debate_btn_loading', 'en'));
    await waitUntil(() => expect(box.style.display).toBe('block'));
    expect(btn.textContent).toBe(t('debate_btn_close', 'en'));
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    const panel = box.querySelector('.interlocutor-panel');
    expect(panel).not.toBeNull();
    btn.click();
    await waitUntil(() => expect(box.style.display).toBe('none'));
    expect(btn.textContent).toBe(t('debate_btn_open', 'en'));
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    btn.click();
    await waitUntil(() => expect(box.style.display).toBe('block'));
    expect(box.querySelector('.interlocutor-panel')).toBe(panel);
  });

  it('a second click while the module loads does not close the panel again', async () => {
    await bootApp();
    const btn = $('#btn-toggle-interlocutor');
    btn.click();
    btn.click();
    await waitUntil(() => expect($('#interlocutor-container').style.display).toBe('block'));
    expect(btn.getAttribute('aria-expanded')).toBe('true');
  });

  it('opening the dictionary puts the word being looked up in the address', async () => {
    await bootApp();
    $<HTMLInputElement>('#dict-search').value = ' citta ';
    $('.rail-btn[data-panel="dictionary"]').click();
    await waitUntil(() => expect(location.hash).toBe('#/dictionary?q=citta'));
  });

  it.each([true, false])('asks the service worker to store the library once the page has settled (worker ready: %s)', async (works) => {
    const postMessage = vi.fn();
    const ready = works ? Promise.resolve({ active: { postMessage } }) : Promise.reject(new Error('no worker'));
    ready.catch(() => {});
    const update = vi.fn(async () => { throw new Error('offline'); });
    const original = Object.getOwnPropertyDescriptor(navigator, 'serviceWorker');
    Object.defineProperty(navigator, 'serviceWorker', { value: { register: async () => ({ update }), ready }, configurable: true });
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    try {
      await bootApp({ skipWait: true });
      await vi.advanceTimersByTimeAsync(9_000);
      expect(update).toHaveBeenCalledTimes(1);
      expect(postMessage).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1_500);
      expect(postMessage.mock.calls).toEqual(works ? [[{ type: 'precache-corpus' }]] : []);
    } finally {
      vi.useRealTimers();
      if (original) Object.defineProperty(navigator, 'serviceWorker', original);
      else Reflect.deleteProperty(navigator, 'serviceWorker');
    }
  });

  // Replacing a module again after vi.resetModules() only works in Node.
  it.skipIf(IN_BROWSER)('shows an error label and logs when the panel module cannot be loaded; a later click retries', async () => {
    vi.doMock('../../src/ai-feature/ui.js', () => {
      throw new Error('chunk failed');
    });
    await bootApp();
    const btn = $('#btn-toggle-interlocutor');
    const box = $('#interlocutor-container');
    btn.click();
    await waitUntil(() => expect(btn.textContent).toBe(t('debate_btn_error', 'en')));
    expect(box.style.display).toBe('none');
    expect(JSON.stringify((console.error as any).mock.calls)).toContain('Failed to load Abhidhammika Interlocutor');
    vi.doUnmock('../../src/ai-feature/ui.js');
    vi.resetModules();
  });

  it('no toggle wiring when the debate widgets are absent', async () => {
    await bootApp({ html: indexHtml.replace('id="btn-toggle-interlocutor"', 'id="gone-toggle"') });
    expect($('#interlocutor-container').style.display).toBe('none');
  });
});

describe('app.ts remaining defensive paths', () => {
  it('label/checkbox sync tolerates missing settings elements (commentary and plain texts)', async () => {
    await bootApp({
      storage: settingsOf({ translationLang: 'pt', commentaryMode: 'en+pt' }),
      hash: '#/tipitaka/the-buddhas-path/texto/0',
      waitFor: () => expect($$('#content .seg').length).toBeGreaterThan(0),
    });
    $('#label-show-pali').id = 'gone-1';
    $('#label-show-translation').id = 'gone-2';
    $('#setting-show-pali').id = 'gone-3';
    $('#setting-show-translation').id = 'gone-4';
    const sel = $<HTMLSelectElement>('#setting-lang');
    sel.value = 'es';
    sel.dispatchEvent(new Event('change'));
    expect($('#gone-1').textContent).toBe(t('settingShowPali', 'es')); // data-i18n applied; commentary label override skipped (element not found by id)
    expect($('.version-tab.active').dataset.versionMode).toBe('en+es');
    // plain text variant
    await bootApp({ ...readerOn(), storage: settingsOf({ translationLang: 'pt' }) });
    $('#label-show-pali').id = 'gone-1';
    $('#label-show-translation').id = 'gone-2';
    $('#setting-show-pali').id = 'gone-3';
    $('#setting-show-translation').id = 'gone-4';
    const sel2 = $<HTMLSelectElement>('#setting-lang');
    sel2.value = 'en';
    sel2.dispatchEvent(new Event('change'));
    expect($('#content .seg[data-seg-id="2"] .translation-line').textContent).toBe('English 2');
  });

  it('language refresh without SRS views (mount points absent at start-up) still localizes the rest', async () => {
    await bootApp({ html: indexHtml.replace('id="srs-mnemonic-main"', 'id="gone-m"') });
    const sel = $<HTMLSelectElement>('#setting-lang');
    sel.value = 'es';
    sel.dispatchEvent(new Event('change'));
    expect($('#tree .group-title').textContent).toBe(t('groupTitle_abhidhamma', 'es'));
    expect($('#gone-m').children.length).toBe(0);
  });

  it('the tree rebuilt after a language change still opens works and dossiers', async () => {
    await bootApp();
    const sel = $<HTMLSelectElement>('#setting-lang');
    sel.value = 'pt';
    sel.dispatchEvent(new Event('change'));
    openWorkByTree('dhammasangani', 'mula');
    await waitUntil(() => expect($$('#content .seg')).toHaveLength(2));
    expect($('#breadcrumb').textContent).toBe(`${t('groupTitle_abhidhamma', 'pt')} › Dhammasaṅgaṇī`);
    $('.dossier-leaf').click();
    await waitUntil(() => expect(document.querySelector('.dossier-root')).not.toBeNull());
    expect($('#breadcrumb').textContent).toBe(`${t('groupTitle_dossiers', 'pt')} › Sukkhavipassaka & Paññāvimutta`);
  });

  it('a hash that only has a query string is ignored', async () => {
    await bootApp({ hash: '#?seg=1' });
    expect($('#content .welcome')).not.toBeNull();
    await bootApp(readerOn());
    history.replaceState(null, '', '#?seg=1');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await new Promise((r) => setTimeout(r, 20));
    expect($$('#content .seg')).toHaveLength(2);
  });
});
