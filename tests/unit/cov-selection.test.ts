import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../src/dictionary.js', () => ({ lookupPali: vi.fn() }));

import { lookupPali } from '../../src/dictionary.js';
import { initSelectionHandler, clearSelection } from '../../src/selection.js';
import { settings } from '../../src/state.js';
import { t } from '../../src/i18n.js';
import { trackListeners } from './cov-shell-helpers.js';

const lookup = lookupPali as unknown as ReturnType<typeof vi.fn>;

const SEG_HTML = (o: { commentary?: boolean; pali?: string; tr?: string; extra?: string } = {}) => `
  <h2 id="outside">Outside heading</h2>
  <div class="seg" data-seg-id="5" data-pali="Original <b>pali</b> text"${o.commentary ? ' data-commentary="true"' : ''}>
    ${o.extra ?? ''}
    <div class="pali-line"><span id="pali-span">${
      o.pali ?? '<span class="pali-word" id="w1" data-word="kusalā">kusalā</span> <span class="pali-word" id="w2" data-word="dhammā">dhammā</span>'
    }</span><button class="bookmark-toggle" id="bm">☆</button></div>
    <div class="translation-line">${o.tr ?? 'Wholesome <i>states</i>'}<button class="bookmark-toggle">☆</button></div>
  </div>`;

const PAGE = (seg = SEG_HTML(), withDictPanel = true) => `
  <nav id="icon-rail"><button class="rail-btn active" data-panel="tipitaka" id="rail-tip"></button><button class="rail-btn" data-panel="dictionary" id="rail-dict"></button></nav>
  <aside id="side-panel" class="collapsed"><div id="panel-tipitaka" class="panel active"></div>${
    withDictPanel ? '<div id="panel-dictionary" class="panel"><input id="dict-search" /></div>' : ''
  }</aside>
  <button id="panel-collapse">›</button>
  <main><div id="content">${seg}</div><div id="elsewhere">else</div></main>
  <div id="selection-popover" class="hidden"></div>`;

let tracker: ReturnType<typeof trackListeners>;
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const flush = () => new Promise<void>((r) => setTimeout(r, 0));
const popover = () => $('#selection-popover');

function select(sn: Node, so: number, en: Node, eo: number) {
  const r = document.createRange();
  r.setStart(sn, so);
  r.setEnd(en, eo);
  const s = window.getSelection()!;
  s.removeAllRanges();
  s.addRange(r);
}
async function up(target: Node, init: MouseEventInit = {}) {
  target.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, ...init }));
  await flush();
}
function mount(html = PAGE(), init = true) {
  document.body.innerHTML = html;
  if (init) initSelectionHandler($('#content'));
}
const textOf = (sel: string) => $(sel).firstChild as Text;

beforeEach(() => {
  tracker = trackListeners();
  lookup.mockReset();
  lookup.mockResolvedValue(null);
  window.getSelection()!.removeAllRanges();
  settings.translationLang = 'pt';
  settings.uiLang = 'en';
  localStorage.clear();
});
afterEach(() => {
  tracker.dispose();
  clearSelection();
  delete (Range.prototype as any).getBoundingClientRect;
  delete (document as any).caretRangeFromPoint;
  delete (document as any).caretPositionFromPoint;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** Without a measured size, as in jsdom, the popover counts as 320 × 200. */
const unmeasured = () =>
  Object.defineProperties(popover(), { offsetWidth: { value: 0, configurable: true }, offsetHeight: { value: 0, configurable: true } });

describe('selection.ts: click on a Pāli word', () => {
  it('highlights the word, opens the dictionary panel with the word, fires paliWordSelected and keeps the popover hidden', async () => {
    mount();
    const evt = vi.fn();
    window.addEventListener('paliWordSelected', evt as any);
    await up($('#w1'));
    expect($('#w1').classList.contains('pali-word-selected')).toBe(true);
    expect($('#w2').classList.contains('pali-word-selected')).toBe(false);
    expect($<HTMLInputElement>('#dict-search').value).toBe('kusalā');
    expect($('#panel-dictionary').classList.contains('active')).toBe(true);
    expect($('#panel-tipitaka').classList.contains('active')).toBe(false);
    expect($('#rail-dict').classList.contains('active')).toBe(true);
    expect($('#rail-tip').classList.contains('active')).toBe(false);
    expect(popover().classList.contains('hidden')).toBe(true);
    expect(evt).toHaveBeenCalledTimes(1);
    expect((evt.mock.calls[0]![0] as CustomEvent).detail).toEqual({ word: 'kusalā' });
    expect(lookup).not.toHaveBeenCalled();
    window.removeEventListener('paliWordSelected', evt as any);
  });

  it('dispatches an input event on the dictionary search box', async () => {
    mount();
    const onInput = vi.fn();
    $('#dict-search').addEventListener('input', onInput);
    await up($('#w2'));
    expect(onInput).toHaveBeenCalledTimes(1);
  });

  it('selecting another word moves the highlight; clearSelection removes it and hides the popover', async () => {
    mount();
    await up($('#w1'));
    await up($('#w2'));
    expect($('#w1').classList.contains('pali-word-selected')).toBe(false);
    expect($('#w2').classList.contains('pali-word-selected')).toBe(true);
    popover().classList.remove('hidden');
    clearSelection();
    expect($('#w2').classList.contains('pali-word-selected')).toBe(false);
    expect(popover().classList.contains('hidden')).toBe(true);
  });

  it('clearSelection works when no popover element exists', () => {
    mount(PAGE().replace('<div id="selection-popover" class="hidden"></div>', ''));
    clearSelection();
    expect(document.getElementById('selection-popover')).toBeNull();
  });

  it('clicks on .bookmark-toggle and .var-note are ignored (previous highlight is kept)', async () => {
    mount(PAGE(SEG_HTML({ pali: '<span class="pali-word" id="w1" data-word="kusalā">kusalā</span><sup class="var-note" id="vn">1</sup>' })));
    await up($('#w1'));
    expect($('#w1').classList.contains('pali-word-selected')).toBe(true);
    $<HTMLInputElement>('#dict-search').value = 'KEEP';
    await up($('#bm'));
    await up($('#vn'));
    expect($<HTMLInputElement>('#dict-search').value).toBe('KEEP');
    expect($('#w1').classList.contains('pali-word-selected')).toBe(true);
  });

  it('expands a collapsed side panel using the saved width (min 120) and updates the collapse button', async () => {
    localStorage.setItem('panelW', '50');
    mount();
    await up($('#w1'));
    expect($('#side-panel').classList.contains('collapsed')).toBe(false);
    expect(document.documentElement.style.getPropertyValue('--panel-w')).toBe('120px');
    expect($('#panel-collapse').textContent).toBe('‹');
  });

  it('uses the saved panelW, and the width of the stylesheet when nothing is saved', async () => {
    localStorage.setItem('panelW', '333');
    mount();
    await up($('#w1'));
    expect(document.documentElement.style.getPropertyValue('--panel-w')).toBe('333px');
    localStorage.clear();
    mount();
    await up($('#w1'));
    expect(document.documentElement.style.getPropertyValue('--panel-w')).toBe('');
  });

  it('does not touch an already expanded panel width', async () => {
    document.documentElement.style.removeProperty('--panel-w');
    mount(PAGE().replace(' class="collapsed"', ''));
    await up($('#w1'));
    expect(document.documentElement.style.getPropertyValue('--panel-w')).toBe('');
  });

  it('tolerates a missing collapse button, side panel and dictionary input', async () => {
    mount(
      PAGE()
        .replace('<button id="panel-collapse">›</button>', '')
        .replace('<input id="dict-search" />', '')
    );
    const evt = vi.fn();
    window.addEventListener('paliWordSelected', evt as any);
    await up($('#w1'));
    expect(evt).toHaveBeenCalledTimes(1);
    expect($('#side-panel').classList.contains('collapsed')).toBe(false);
    window.removeEventListener('paliWordSelected', evt as any);
    mount(PAGE().replace(/<aside[\s\S]*<\/aside>/, ''));
    const evt2 = vi.fn();
    window.addEventListener('paliWordSelected', evt2 as any);
    await up($('#w1'));
    expect(evt2).toHaveBeenCalledTimes(1);
    window.removeEventListener('paliWordSelected', evt2 as any);
  });

  it('keeps the dictionary-search value untouched when the cleaned word is empty (normalisation-only punctuation U+037E)', async () => {
    // U+037E (Greek question mark) is not in the punctuation class but NFC-normalises to ";" which is.
    mount(PAGE(SEG_HTML({ pali: ';' })));
    const p = textOf('#pali-span');
    select(p, 0, p, 1);
    const evt = vi.fn();
    window.addEventListener('paliWordSelected', evt as any);
    await up($('#pali-span'));
    expect(evt).not.toHaveBeenCalled();
    expect($<HTMLInputElement>('#dict-search').value).toBe('');
    expect(popover().classList.contains('hidden')).toBe(true);
    window.removeEventListener('paliWordSelected', evt as any);
  });
});

describe('selection.ts: mousedown outside', () => {
  it('clears selection when pressing outside popover/content/side panel/rail; keeps it for inside targets', async () => {
    mount();
    await up($('#w1'));
    for (const sel of ['#w1', '#side-panel', '#panel-tipitaka', '#rail-tip', '#icon-rail', '#selection-popover']) {
      $(sel).dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      expect($('#w1').classList.contains('pali-word-selected'), sel).toBe(true);
    }
    popover().classList.remove('hidden');
    $('#elsewhere').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect($('#w1').classList.contains('pali-word-selected')).toBe(false);
    expect(popover().classList.contains('hidden')).toBe(true);
  });

  it('works without side panel / icon rail present', async () => {
    mount(PAGE().replace(/<nav[\s\S]*<\/nav>/, '').replace(/<aside[\s\S]*<\/aside>/, ''));
    await up($('#w1'));
    $('#elsewhere').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect($('#w1').classList.contains('pali-word-selected')).toBe(false);
  });

  it('is a no-op when the popover element does not exist (nothing is cleared)', async () => {
    mount(PAGE().replace('<div id="selection-popover" class="hidden"></div>', ''));
    await up($('#w1'));
    expect($('#w1').classList.contains('pali-word-selected')).toBe(true);
    $('#elsewhere').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect($('#w1').classList.contains('pali-word-selected')).toBe(true);
  });
});

describe('selection.ts: explicit text selections in the Pāli line', () => {
  it('multi-word selection highlights only the first intersected word and looks up the first token', async () => {
    mount();
    const a = textOf('#w1');
    const b = textOf('#w2');
    select(a, 0, b, 6);
    const evt = vi.fn();
    window.addEventListener('paliWordSelected', evt as any);
    await up($('#pali-span'));
    expect($('#w1').classList.contains('pali-word-selected')).toBe(true);
    expect($('#w2').classList.contains('pali-word-selected')).toBe(false);
    expect((evt.mock.calls[0]![0] as CustomEvent).detail.word).toBe('kusalā');
    expect($<HTMLInputElement>('#dict-search').value).toBe('kusalā');
    window.removeEventListener('paliWordSelected', evt as any);
  });

  it('partial selection inside one word resolves to the full word (data-word)', async () => {
    mount();
    const a = textOf('#w2');
    select(a, 1, a, 4);
    await up($('#w2'), { bubbles: true });
    // click path: selection non-collapsed => explicit selection path
    expect($('#w2').classList.contains('pali-word-selected')).toBe(true);
    expect($<HTMLInputElement>('#dict-search').value).toBe('dhammā');
  });

  it('several tokens but only one wrapped word intersected: word replaces the selected text', async () => {
    mount(PAGE(SEG_HTML({ pali: '<span class="pali-word" id="w1" data-word="kusalā">kusalā</span> plain words' })));
    const sp = $('#pali-span');
    select(textOf('#w1'), 0, sp.lastChild!, 6);
    await up(sp);
    expect($<HTMLInputElement>('#dict-search').value).toBe('kusalā');
  });

  it('selection with no wrapped words: nothing highlighted, first cleaned token (punctuation stripped) is searched', async () => {
    mount(PAGE(SEG_HTML({ pali: '«"…, mettā karuṇā' })));
    const p = textOf('#pali-span');
    select(p, 0, p, p.length);
    await up($('#pali-span'));
    expect(document.querySelector('.pali-word-selected')).toBeNull();
    expect($<HTMLInputElement>('#dict-search').value).toBe('…');
  });

  it('selection of only punctuation does not activate the dictionary tab', async () => {
    mount(PAGE(SEG_HTML({ pali: '«»,.' })));
    const p = textOf('#pali-span');
    select(p, 0, p, 4);
    await up($('#pali-span'));
    expect($<HTMLInputElement>('#dict-search').value).toBe('');
    expect($('#panel-dictionary').classList.contains('active')).toBe(false);
    expect(popover().classList.contains('hidden')).toBe(true);
  });

  it('if intersectsNode throws, falls back to the word containing the selection start', async () => {
    mount();
    vi.spyOn(Range.prototype, 'intersectsNode').mockImplementation(() => {
      throw new Error('detached');
    });
    const a = textOf('#w2');
    select(a, 0, a, 3);
    await up($('#pali-span'));
    expect($('#w2').classList.contains('pali-word-selected')).toBe(true);
    expect($<HTMLInputElement>('#dict-search').value).toBe('dhammā');
  });

  it('if intersectsNode throws and only the END is inside a word, that word is used', async () => {
    mount(PAGE(SEG_HTML({ pali: 'plain <span class="pali-word" id="w1" data-word="kusalā">kusalā</span>' })));
    vi.spyOn(Range.prototype, 'intersectsNode').mockImplementation(() => {
      throw new Error('detached');
    });
    select($('#pali-span').firstChild!, 0, textOf('#w1'), 3);
    await up($('#pali-span'));
    expect($('#w1').classList.contains('pali-word-selected')).toBe(true);
    expect($<HTMLInputElement>('#dict-search').value).toBe('kusalā');
  });

  it('seg without any pali/translation line is treated as Pāli', async () => {
    mount(PAGE('<div class="seg" data-seg-id="1" data-pali="x"><p id="p1">uttara mettā</p></div>'));
    select(textOf('#p1'), 0, textOf('#p1'), 6);
    await up($('#p1'));
    expect($<HTMLInputElement>('#dict-search').value).toBe('uttara');
  });
});

describe('selection.ts: classification and bail-outs', () => {
  it('selection outside any .seg clears everything', async () => {
    mount();
    await up($('#w1'));
    select(textOf('#outside'), 0, textOf('#outside'), 3);
    popover().classList.remove('hidden');
    await up($('#outside'));
    expect(document.querySelector('.pali-word-selected')).toBeNull();
    expect(popover().classList.contains('hidden')).toBe(true);
  });

  it('segDiv is found through the end node when the start is outside any seg', async () => {
    mount(undefined, true);
    select(textOf('#outside'), 0, textOf('#w1'), 3);
    await up($('#outside'));
    expect($('#w1').classList.contains('pali-word-selected')).toBe(true);
    expect($<HTMLInputElement>('#dict-search').value).toBe('kusalā');
  });

  it('selection that is in neither the Pāli nor the translation line clears', async () => {
    mount(PAGE(SEG_HTML({ extra: '<p id="neutral">neutral text</p>' })));
    await up($('#w1'));
    select(textOf('#neutral'), 0, textOf('#neutral'), 5);
    await up($('#neutral'));
    expect(document.querySelector('.pali-word-selected')).toBeNull();
    expect($<HTMLInputElement>('#dict-search').value).toBe('kusalā');
    expect(popover().classList.contains('hidden')).toBe(true);
  });

  it('start outside lines but end in the Pāli line counts as Pāli', async () => {
    mount(PAGE(SEG_HTML({ extra: '<p id="neutral">neutral text</p>', pali: 'mettā karuṇā' })));
    select(textOf('#neutral'), 0, textOf('#pali-span'), 5);
    await up($('#neutral'));
    // classified as Pāli through the END node, so the dictionary tab is activated with the first token
    expect($<HTMLInputElement>('#dict-search').value).toBe('neutral');
    expect($('#panel-dictionary').classList.contains('active')).toBe(true);
  });

  it('commentary segment without an explicit selection (plain click) clears', async () => {
    mount(PAGE(SEG_HTML({ commentary: true })));
    await up($('#w1'));
    expect(document.querySelector('.pali-word-selected')).toBeNull();
    expect($<HTMLInputElement>('#dict-search').value).toBe('');
    expect(popover().classList.contains('hidden')).toBe(true);
  });
});

describe('selection.ts: tap-to-define fallback (no selection, no word span clicked)', () => {
  const caretAt = (node: Node, off: number) => {
    (document as any).caretRangeFromPoint = vi.fn(() => {
      const r = document.createRange();
      r.setStart(node, off);
      r.collapse(true);
      return r;
    });
  };

  it('caretRangeFromPoint inside a wrapped word resolves to that word (parentWord path)', async () => {
    mount();
    caretAt(textOf('#w2'), 2);
    await up($('.seg'), { clientX: 10, clientY: 20 });
    expect((document as any).caretRangeFromPoint).toHaveBeenCalledWith(10, 20);
    expect($('#w2').classList.contains('pali-word-selected')).toBe(true);
    expect($<HTMLInputElement>('#dict-search').value).toBe('dhammā');
  });

  it('expands to word boundaries in unwrapped text (Unicode letters)', async () => {
    mount(PAGE(SEG_HTML({ pali: 'aa mettā-karuṇā bb' })));
    caretAt(textOf('#pali-span'), 6);
    await up($('.seg'));
    expect($<HTMLInputElement>('#dict-search').value).toBe('mettā');
  });

  it('caret at end of text uses the previous character', async () => {
    mount(PAGE(SEG_HTML({ pali: 'aa karuṇā' })));
    const n = textOf('#pali-span');
    caretAt(n, n.length);
    await up($('.seg'));
    expect($<HTMLInputElement>('#dict-search').value).toBe('karuṇā');
  });

  it('caret on whitespace / punctuation selects nothing and clears', async () => {
    mount(PAGE(SEG_HTML({ pali: 'aa bb' })));
    $<HTMLInputElement>('#dict-search').value = 'before';
    caretAt(textOf('#pali-span'), 2);
    await up($('.seg'));
    expect($<HTMLInputElement>('#dict-search').value).toBe('before');
    expect(popover().classList.contains('hidden')).toBe(true);
  });

  it('caret at offset 0 of an empty text node selects nothing', async () => {
    mount(PAGE(SEG_HTML({ pali: 'x' })));
    $<HTMLInputElement>('#dict-search').value = 'before';
    const empty = document.createTextNode('');
    $('#pali-span').appendChild(empty);
    caretAt(empty, 0);
    await up($('.seg'));
    expect($<HTMLInputElement>('#dict-search').value).toBe('before');
  });

  it('caret range whose container is an element (not text) selects nothing', async () => {
    mount();
    $<HTMLInputElement>('#dict-search').value = 'before';
    caretAt($('.seg'), 0);
    await up($('.seg'));
    expect($<HTMLInputElement>('#dict-search').value).toBe('before');
  });

  it('caretRangeFromPoint returning null clears', async () => {
    mount();
    $<HTMLInputElement>('#dict-search').value = 'before';
    (document as any).caretRangeFromPoint = vi.fn(() => null);
    await up($('.seg'));
    expect($<HTMLInputElement>('#dict-search').value).toBe('before');
  });

  it('no caret API at all clears', async () => {
    mount();
    popover().classList.remove('hidden');
    await up($('.seg'));
    expect(popover().classList.contains('hidden')).toBe(true);
  });

  it('caretPositionFromPoint is used when caretRangeFromPoint is missing', async () => {
    mount();
    (document as any).caretPositionFromPoint = vi.fn(() => ({ offsetNode: textOf('#w1'), offset: 1 }));
    await up($('.seg'), { clientX: 3, clientY: 4 });
    expect((document as any).caretPositionFromPoint).toHaveBeenCalledWith(3, 4);
    expect($<HTMLInputElement>('#dict-search').value).toBe('kusalā');
  });

  it('caretPositionFromPoint returning null clears', async () => {
    mount();
    (document as any).caretPositionFromPoint = vi.fn(() => null);
    $<HTMLInputElement>('#dict-search').value = 'before';
    await up($('.seg'));
    expect($<HTMLInputElement>('#dict-search').value).toBe('before');
  });

  it('a caret in a detached text node (no parent element) clears', async () => {
    mount();
    const orphan = document.createTextNode('orphan');
    caretAt(orphan, 2);
    $<HTMLInputElement>('#dict-search').value = 'before';
    await up($('.seg'));
    expect($<HTMLInputElement>('#dict-search').value).toBe('before');
  });

  it('a mouseup whose target is a text node (not an Element) is handled via the fallback', async () => {
    mount();
    caretAt(textOf('#w1'), 1);
    await up(textOf('#w1'));
    expect($<HTMLInputElement>('#dict-search').value).toBe('kusalā');
  });
});

describe('selection.ts: popover (no dictionary panel in the UI)', () => {
  beforeEach(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(() => Promise.resolve()) }, configurable: true });
  });
  afterEach(() => {
    delete (navigator as any).clipboard;
  });
  const NO_DICT = (seg = SEG_HTML()) => PAGE(seg, false);

  it('Pāli selection: shows translation counterpart (without bookmark buttons), localized header, dictionary hit and positions the popover', async () => {
    lookup.mockImplementation(async (w: string) =>
      w === 'dhammā' ? { h: 'dhamma', senses: [{ pos: 'n.', en: 'phenomenon', pt: 'fenômeno', es: 'fenómeno' }] } : null
    );
    mount(NO_DICT());
    unmeasured();
    const a = textOf('#w1');
    const b = textOf('#w2');
    select(a, 0, b, 6);
    Range.prototype.getBoundingClientRect = () => ({ left: 100, right: 200, top: 50, bottom: 70, width: 100, height: 20 } as DOMRect);
    await up($('#pali-span'));
    expect(lookup.mock.calls.map((c) => c[0])).toEqual(['kusalā', 'dhammā']);
    const p = popover();
    expect(p.classList.contains('hidden')).toBe(false);
    expect(p.style.visibility).toBe('');
    expect(p.querySelector('.sp-header > span')!.textContent).toBe(t('selectionTranslLabel', 'en'));
    expect(p.querySelector('.sp-text')!.innerHTML).toBe('Wholesome <i>states</i>');
    expect(p.querySelector('.sp-text')!.classList.contains('sp-empty')).toBe(false);
    expect(p.querySelector('.sp-divider')).not.toBeNull();
    expect(p.querySelector('.sp-dict-section')!.textContent).toBe(t('selectionDictLabel', 'en'));
    expect(p.querySelector('.sp-dict-head')!.textContent).toBe('dhamma');
    expect(p.querySelector('.sp-dict-pos')!.textContent).toBe('n.');
    expect(p.querySelector('.sp-dict-meaning')!.textContent).toBe('fenômeno');
    // jsdom offsetWidth/Height are 0 -> 320x200 fallbacks; rect.right+14 = 214
    expect(p.style.left).toBe('214px');
    expect(p.style.top).toBe('50px');
    const close = p.querySelector<HTMLButtonElement>('.sp-close')!;
    expect(close.textContent).toBe('×');
    expect(close.getAttribute('aria-label')).toBe(t('close', 'en'));
    close.click();
    expect(p.classList.contains('hidden')).toBe(true);
    expect(document.querySelector('.pali-word-selected')).toBeNull();
  });

  it('only the first 3 tokens are looked up and lookup stops at the first hit', async () => {
    lookup.mockImplementation(async (w: string) => (w === 'b' ? { h: 'B', pos: 'adj', en: 'bee', pt: 'abelha', es: 'abeja' } : null));
    mount(NO_DICT(SEG_HTML({ pali: 'a b c d e' })));
    select(textOf('#pali-span'), 0, textOf('#pali-span'), 9);
    await up($('#pali-span'));
    expect(lookup.mock.calls.map((c) => c[0])).toEqual(['a', 'b']);
    expect(popover().querySelector('.sp-dict-head')!.textContent).toBe('B');
    expect(popover().querySelector('.sp-dict-pos')!.textContent).toBe('adj');
    expect(popover().querySelector('.sp-dict-meaning')!.textContent).toBe('abelha');
  });

  it('looks up at most 3 words when none match and renders no dictionary section', async () => {
    mount(NO_DICT(SEG_HTML({ pali: 'a b c d e' })));
    select(textOf('#pali-span'), 0, textOf('#pali-span'), 9);
    await up($('#pali-span'));
    expect(lookup.mock.calls.map((c) => c[0])).toEqual(['a', 'b', 'c']);
    expect(popover().querySelector('.sp-divider')).toBeNull();
    expect(popover().querySelector('.sp-dict-section')).toBeNull();
  });

  it('dictionary entries: meaning uses translationLang; entry without pos has no pos span; core entry with no senses renders empty meaning', async () => {
    settings.translationLang = 'es';
    lookup.mockResolvedValueOnce({ h: 'x', en: 'e', pt: 'p', es: 'espanol' });
    mount(NO_DICT(SEG_HTML({ pali: 'x' })));
    select(textOf('#pali-span'), 0, textOf('#pali-span'), 1);
    await up($('#pali-span'));
    expect(popover().querySelector('.sp-dict-meaning')!.textContent).toBe('espanol');
    expect(popover().querySelector('.sp-dict-pos')).toBeNull();

    lookup.mockResolvedValueOnce({ h: 'y', senses: [] });
    select(textOf('#pali-span'), 0, textOf('#pali-span'), 1);
    await up($('#pali-span'));
    expect(popover().querySelector('.sp-dict-head')!.textContent).toBe('y');
    expect(popover().querySelector('.sp-dict-pos')).toBeNull();
    expect(popover().querySelector('.sp-dict-meaning')!.textContent).toBe('');
  });

  it('empty counterpart translation shows an em dash with sp-empty; selection in the translation shows data-pali and the Pāli label', async () => {
    mount(NO_DICT(SEG_HTML({ tr: '' })));
    select(textOf('#pali-span').parentElement!.firstChild!, 0, $('#w1').firstChild!, 3);
    await up($('#pali-span'));
    const txt = popover().querySelector('.sp-text')!;
    expect(txt.textContent).toBe('—');
    expect(txt.classList.contains('sp-empty')).toBe(true);
  });

  it('selection inside the translation: label Pāli, counterpart is data-pali HTML, no dictionary lookup', async () => {
    mount(NO_DICT());
    const tr = $('.translation-line');
    select(tr.firstChild!, 0, tr.firstChild!, 4);
    await up(tr);
    expect(popover().querySelector('.sp-header > span')!.textContent).toBe(t('selectionPaliLabel', 'en'));
    expect(popover().querySelector('.sp-text')!.innerHTML).toBe('Original <b>pali</b> text');
    expect(lookup).not.toHaveBeenCalled();
    expect(document.querySelector('.pali-word-selected')).toBeNull();
    expect(popover().querySelector('.sp-divider')).toBeNull();
  });

  it('translation selection on a segment without data-pali shows the empty marker', async () => {
    mount(NO_DICT(SEG_HTML().replace(' data-pali="Original <b>pali</b> text"', '')));
    const tr = $('.translation-line');
    select(tr.firstChild!, 0, tr.firstChild!, 4);
    await up(tr);
    expect(popover().querySelector('.sp-text')!.textContent).toBe('—');
    expect(popover().querySelector('.sp-text')!.classList.contains('sp-empty')).toBe(true);
  });

  it('commentary: translation selection uses the "original" label; Pāli-line selection shows translation, no lookup, no dictionary tab', async () => {
    mount(NO_DICT(SEG_HTML({ commentary: true, pali: 'English original' })));
    const tr = $('.translation-line');
    select(tr.firstChild!, 0, tr.firstChild!, 4);
    await up(tr);
    expect(popover().querySelector('.sp-header > span')!.textContent).toBe(t('selectionOriginalLabel', 'en'));

    select(textOf('#pali-span'), 0, textOf('#pali-span'), 7);
    const evt = vi.fn();
    window.addEventListener('paliWordSelected', evt as any);
    await up($('#pali-span'));
    expect(popover().querySelector('.sp-header > span')!.textContent).toBe(t('selectionTranslLabel', 'en'));
    expect(lookup).not.toHaveBeenCalled();
    expect(evt).not.toHaveBeenCalled();
    window.removeEventListener('paliWordSelected', evt as any);
  });

  it('header labels follow settings.uiLang', async () => {
    settings.uiLang = 'es';
    mount(NO_DICT());
    select(textOf('#w1'), 0, textOf('#w1'), 3);
    await up($('#w1'));
    expect(popover().querySelector('.sp-header > span')!.textContent).toBe(t('selectionTranslLabel', 'es'));
    expect(popover().querySelector('.sp-close')!.getAttribute('aria-label')).toBe(t('close', 'es'));
  });

  describe('positioning', () => {
    const rectOf = (l: number, r: number, tp: number) =>
      (Range.prototype.getBoundingClientRect = () => ({ left: l, right: r, top: tp, bottom: tp + 10, width: r - l, height: 10 } as DOMRect));
    const open = async () => {
      mount(NO_DICT());
      unmeasured();
      select(textOf('#w1'), 0, textOf('#w1'), 3);
      await up($('#w1'));
      return popover();
    };

    it('flips to the left of the selection when it would overflow right, clamps at 8px', async () => {
      rectOf(700, 900, 100); // 914+320 > 1016 -> left = 700-320-14 = 366
      let p = await open();
      expect(p.style.left).toBe('366px');
      rectOf(100, 900, 100); // flip -> negative -> 8
      p = await open();
      expect(p.style.left).toBe('8px');
    });

    it('bottom overflow pins to viewport bottom, top overflow pins to 8px', async () => {
      rectOf(10, 20, 700); // 700+200 > 760 -> 768-200-8
      let p = await open();
      expect(p.style.top).toBe('560px');
      rectOf(10, 20, -50);
      p = await open();
      expect(p.style.top).toBe('8px');
    });

    it('uses real offsetWidth/offsetHeight when available', async () => {
      rectOf(10, 100, 30);
      mount(NO_DICT());
      Object.defineProperty(popover(), 'offsetWidth', { value: 1000, configurable: true });
      Object.defineProperty(popover(), 'offsetHeight', { value: 740, configurable: true });
      select(textOf('#w1'), 0, textOf('#w1'), 3);
      await up($('#w1'));
      // left: 114+1000 > 1016 -> 10-1000-14 <8 -> 8; top 30+740 > 760 -> 768-740-8 = 20
      expect(popover().style.left).toBe('8px');
      expect(popover().style.top).toBe('20px');
    });

    it('falls back to the element rect when Range has no getBoundingClientRect (jsdom)', async () => {
      mount(NO_DICT());
      unmeasured();
      vi.spyOn($('#w1'), 'getBoundingClientRect').mockReturnValue({ left: 0, right: 0, top: 0, bottom: 0 } as DOMRect);
      select(textOf('#w1'), 0, textOf('#w1'), 3);
      await up($('#w1'));
      expect(popover().style.left).toBe('14px');
      expect(popover().style.top).toBe('8px');
    });

    it('click on a word with the popover shown uses the word span rect', async () => {
      mount(NO_DICT());
      unmeasured();
      vi.spyOn($('#w1'), 'getBoundingClientRect').mockReturnValue({ left: 40, right: 60, top: 300, bottom: 310, width: 20, height: 10 } as DOMRect);
      await up($('#w1'));
      expect($('#w1').classList.contains('pali-word-selected')).toBe(true);
      expect(popover().style.left).toBe('74px');
      expect(popover().style.top).toBe('300px');
    });
  });

  describe('copy link button', () => {
    const openPop = async () => {
      history.replaceState(null, '', '/page.html#/tipitaka/w/mula/3?seg=1&x=2');
      mount(NO_DICT());
      select(textOf('#w1'), 0, textOf('#w1'), 3);
      await up($('#w1'));
      return popover().querySelector<HTMLButtonElement>('.sp-link-btn')!;
    };
    afterEach(() => history.replaceState(null, '', '/'));

    it('has localized title/aria-label and copies origin+path+hash(without old query)+?seg=<segId>; shows ✓ for 2s then restores', async () => {
      const btn = await openPop();
      expect(btn.title).toBe(t('copyLink', 'en'));
      expect(btn.getAttribute('aria-label')).toBe(t('copyLink', 'en'));
      const svg = btn.innerHTML;
      expect(svg).toContain('<svg');
      vi.useFakeTimers();
      btn.click();
      await vi.advanceTimersByTimeAsync(0);
      expect((navigator.clipboard.writeText as any)).toHaveBeenCalledWith(
        `${window.location.origin}/page.html#/tipitaka/w/mula/3?seg=5`
      );
      expect(btn.innerHTML).toBe('✓');
      await vi.advanceTimersByTimeAsync(1999);
      expect(btn.innerHTML).toBe('✓');
      await vi.advanceTimersByTimeAsync(1);
      expect(btn.innerHTML).toBe(svg);
    });

    it('shows ✗ when the clipboard write is rejected, then restores', async () => {
      const btn = await openPop();
      (navigator.clipboard.writeText as any).mockImplementationOnce(() => Promise.reject(new Error('denied')));
      const svg = btn.innerHTML;
      vi.useFakeTimers();
      btn.click();
      await vi.advanceTimersByTimeAsync(0);
      expect(btn.innerHTML).toBe('✗');
      await vi.advanceTimersByTimeAsync(2000);
      expect(btn.innerHTML).toBe(svg);
    });
  });
});


describe('selection.ts: word spans without data-word and other edge inputs', () => {
  it('click on a word span lacking data-word uses its text', async () => {
    mount(PAGE(SEG_HTML({ pali: '<span class="pali-word" id="w1">mettā</span>' })));
    await up($('#w1'));
    expect($<HTMLInputElement>('#dict-search').value).toBe('mettā');
    expect($('#w1').classList.contains('pali-word-selected')).toBe(true);
  });

  it('click on an empty word span yields no text and clears', async () => {
    mount(PAGE(SEG_HTML({ pali: '<span class="pali-word" id="w1"></span>' })));
    $<HTMLInputElement>('#dict-search').value = 'before';
    await up($('#w1'));
    expect($<HTMLInputElement>('#dict-search').value).toBe('before');
    expect(document.querySelector('.pali-word-selected')).toBeNull();
  });

  it('tap fallback inside a word span lacking data-word uses its text content', async () => {
    mount(PAGE(SEG_HTML({ pali: '<span class="pali-word" id="w1">karuṇā</span>' })));
    (document as any).caretRangeFromPoint = () => {
      const r = document.createRange();
      r.setStart(textOf('#w1'), 2);
      r.collapse(true);
      return r;
    };
    await up($('.seg'));
    expect($<HTMLInputElement>('#dict-search').value).toBe('karuṇā');
  });

  it('tap fallback inside an empty-text word span selects nothing', async () => {
    mount(PAGE(SEG_HTML({ pali: '<span class="pali-word" id="w1"></span>' })));
    const empty = document.createTextNode('');
    $('#w1').appendChild(empty);
    $<HTMLInputElement>('#dict-search').value = 'before';
    (document as any).caretRangeFromPoint = () => {
      const r = document.createRange();
      r.setStart(empty, 0);
      r.collapse(true);
      return r;
    };
    await up($('.seg'));
    expect($<HTMLInputElement>('#dict-search').value).toBe('before');
  });

  it('explicit single-token selection over a data-word-less span uses the span text', async () => {
    mount(PAGE(SEG_HTML({ pali: '<span class="pali-word" id="w1">kusalā</span>' })));
    select(textOf('#w1'), 1, textOf('#w1'), 4);
    await up($('#pali-span'));
    expect($<HTMLInputElement>('#dict-search').value).toBe('kusalā');
  });

  it('explicit selection crossing an empty word span keeps the selected text', async () => {
    mount(PAGE(SEG_HTML({ pali: 'ab<span class="pali-word" id="e"></span>cd' })));
    const sp = $('#pali-span');
    select(sp.firstChild!, 0, sp.lastChild!, 2);
    await up(sp);
    expect($<HTMLInputElement>('#dict-search').value).toBe('abcd');
  });

  it('a Range-like object without endContainer falls back to startContainer', async () => {
    mount();
    const node = textOf('#w1');
    vi.spyOn(window, 'getSelection').mockReturnValue({
      isCollapsed: false,
      rangeCount: 1,
      toString: () => 'kusalā',
      getRangeAt: () => ({
        startContainer: node,
        startOffset: 0,
        intersectsNode: () => false,
      }),
    } as unknown as Selection);
    await up($('#pali-span'));
    expect($('#w1').classList.contains('pali-word-selected')).toBe(true);
    expect($<HTMLInputElement>('#dict-search').value).toBe('kusalā');
  });

  it('popover is not built (and nothing throws) when the popover element is missing and no dictionary panel exists', async () => {
    mount(PAGE(SEG_HTML(), false).replace('<div id="selection-popover" class="hidden"></div>', ''));
    const tr = $('.translation-line');
    select(tr.firstChild!, 0, tr.firstChild!, 4);
    await up(tr);
    expect(document.querySelector('.sp-header')).toBeNull();
    expect(document.getElementById('selection-popover')).toBeNull();
  });

  it('a Pāli selection in a segment without a translation line shows the empty marker', async () => {
    mount(PAGE('<div class="seg" data-seg-id="9" data-pali="x"><p id="p1">uttara</p></div>', false));
    select(textOf('#p1'), 0, textOf('#p1'), 3);
    await up($('#p1'));
    const txt = popover().querySelector('.sp-text')!;
    expect(txt.textContent).toBe('—');
    expect(txt.classList.contains('sp-empty')).toBe(true);
  });
});
