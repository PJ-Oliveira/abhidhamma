import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { t } from '../../src/i18n.js';

const seg = (over: Record<string, unknown> = {}) => ({
  id: 1,
  rend: 'bodytext',
  paranum: null as string | null,
  pali: 'Kusalā dhammā',
  en: 'Wholesome states',
  pt: 'Estados benéficos',
  es: 'Estados saludables',
  ...over,
});

describe('reader.ts loadChunk', () => {
  afterEach(() => vi.restoreAllMocks());

  it('fetches data/works/<work>/<file>, parses JSON and caches by work/part/file (second call does not refetch)', async () => {
    vi.resetModules();
    const { loadChunk } = await import('../../src/reader.js');
    const data = [seg({ id: 9 })];
    const f = vi.fn(async () => new Response(JSON.stringify(data), { status: 200 }));
    globalThis.fetch = f as any;
    const a = await loadChunk('w1', 'mula', 'mula__0.json');
    expect(f).toHaveBeenCalledTimes(1);
    expect(f).toHaveBeenCalledWith('data/works/w1/mula__0.json');
    expect(a).toEqual(data);
    const b = await loadChunk('w1', 'mula', 'mula__0.json');
    expect(b).toBe(a);
    expect(f).toHaveBeenCalledTimes(1);
    // different part key with same file name => distinct cache entry
    await loadChunk('w1', 'attha', 'mula__0.json');
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('rejects with the cache key on HTTP failure, logs status and does not cache the failure', async () => {
    vi.resetModules();
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { loadChunk } = await import('../../src/reader.js');
    let ok = false;
    const f = vi.fn(async () => (ok ? new Response('[]', { status: 200 }) : new Response('x', { status: 503 })));
    globalThis.fetch = f as any;
    await expect(loadChunk('w2', 'mula', 'a.json')).rejects.toThrow('Falha ao carregar w2/mula/a.json');
    expect(err).toHaveBeenCalled();
    expect(JSON.stringify(err.mock.calls)).toContain('503');
    ok = true;
    await expect(loadChunk('w2', 'mula', 'a.json')).resolves.toEqual([]);
    expect(f).toHaveBeenCalledTimes(2);
  });
});

describe('reader.ts renderSegments', () => {
  let c: HTMLElement;
  let settings: typeof import('../../src/state.js').settings;
  let render: typeof import('../../src/reader.js').renderSegments;
  beforeEach(async () => {
    vi.resetModules();
    ({ renderSegments: render } = await import('../../src/reader.js'));
    ({ settings } = await import('../../src/state.js'));
    c = document.createElement('div');
    document.body.appendChild(c);
    settings.translationLang = 'pt';
    settings.uiLang = 'en';
    settings.showPali = true;
    settings.showTranslation = true;
  });

  it('builds seg structure with data attributes, paranum badge and clears previous content', () => {
    c.innerHTML = '<p id="stale">stale</p>';
    render([seg({ id: 7, rend: 'gatha', paranum: '12' })] as any, c);
    expect(c.querySelector('#stale')).toBeNull();
    const div = c.querySelector<HTMLElement>('.seg')!;
    expect(div.dataset.rend).toBe('gatha');
    expect(div.dataset.segId).toBe('7');
    expect(div.dataset.pali).toBe('Kusalā dhammā');
    expect(div.dataset.commentary).toBeUndefined();
    expect(div.querySelector('.paranum-badge')!.textContent).toBe('12');
    expect(div.querySelector('.translation-line')!.textContent).toBe('Estados benéficos');
    expect(div.className).toBe('seg');
  });

  it('no paranum badge when paranum is null; empty pali yields empty data-pali and empty pali text', () => {
    render([seg({ pali: '', pt: '' })] as any, c);
    const div = c.querySelector<HTMLElement>('.seg')!;
    expect(div.querySelector('.paranum-badge')).toBeNull();
    expect(div.dataset.pali).toBe('');
    expect(div.querySelector('.pali-line > span')!.textContent).toBe('');
    // translation empty and pali shown -> translation line hidden
    expect((div.querySelector('.translation-line') as HTMLElement).style.display).toBe('none');
  });

  it('undefined pali is treated like empty (|| "" fallbacks)', () => {
    render([seg({ pali: undefined })] as any, c);
    const div = c.querySelector<HTMLElement>('.seg')!;
    expect(div.dataset.pali).toBe('');
    expect(div.querySelector('.pali-line > span')!.innerHTML).toBe('');
  });

  it('wraps each Pāli word (incl. apostrophe compounds) into .pali-word with data-word, preserving punctuation, but not inside .var-note', () => {
    render([seg({ pali: "Kusalā, dhammā’ti x'y <sup class=\"var-note\" data-note=\"0\">note</sup>." })] as any, c);
    const words = Array.from(c.querySelectorAll<HTMLElement>('.pali-word'));
    expect(words.map((w) => w.dataset.word)).toEqual(['Kusalā', 'dhammā’ti', "x'y"]);
    expect(words.map((w) => w.textContent)).toEqual(['Kusalā', 'dhammā’ti', "x'y"]);
    expect(c.querySelector('.var-note .pali-word')).toBeNull();
    expect(c.querySelector('.var-note')!.textContent).toBe('note');
    expect(c.querySelector('.pali-line > span')!.textContent).toBe("Kusalā, dhammā’ti x'y note.");
  });

  it('text nodes without any letters (digits/punctuation) are left untouched', () => {
    render([seg({ pali: '123 — 456' })] as any, c);
    expect(c.querySelector('.pali-word')).toBeNull();
    expect(c.querySelector('.pali-line > span')!.textContent).toBe('123 — 456');
  });

  it('empty text nodes reported by the DOM walker are skipped without breaking the other words', () => {
    const real = document.createTreeWalker.bind(document);
    const spy = vi.spyOn(document, 'createTreeWalker').mockImplementation(((root: Node, what: number) => {
      const w = real(root, what);
      const queue: Node[] = [document.createTextNode('')];
      let n = w.nextNode();
      while (n) {
        queue.push(n);
        n = w.nextNode();
      }
      return { nextNode: () => queue.shift() ?? null } as unknown as TreeWalker;
    }) as any);
    render([seg({ pali: 'Mettā karuṇā' })] as any, c);
    spy.mockRestore();
    expect(Array.from(c.querySelectorAll<HTMLElement>('.pali-word')).map((w) => w.dataset.word)).toEqual(['Mettā', 'karuṇā']);
  });

  it('commentary: no word wrapping, data-commentary=true; non-commentary default has no flag', () => {
    render([seg()] as any, c, { isCommentary: true, effectiveLang: 'pt', showPaliOverride: true, showTranslationOverride: true });
    expect(c.querySelector('.pali-word')).toBeNull();
    expect(c.querySelector<HTMLElement>('.seg')!.dataset.commentary).toBe('true');
  });

  it('uses settings (lang/showPali/showTranslation) when no overrides given', () => {
    settings.translationLang = 'es';
    settings.showPali = false;
    settings.showTranslation = true;
    render([seg()] as any, c);
    const div = c.querySelector<HTMLElement>('.seg')!;
    expect(div.classList.contains('no-pali')).toBe(true);
    expect(div.classList.contains('no-translation')).toBe(false);
    expect(div.querySelector('.translation-line')!.textContent).toContain('Estados saludables');

    settings.showPali = true;
    settings.showTranslation = false;
    render([seg()] as any, c);
    const d2 = c.querySelector<HTMLElement>('.seg')!;
    expect(d2.classList.contains('no-translation')).toBe(true);
    expect(d2.classList.contains('no-pali')).toBe(false);
  });

  it('overrides win over settings (effectiveLang en -> english text for non-commentary lookup by lang key)', () => {
    settings.showPali = false;
    render([seg()] as any, c, { effectiveLang: 'en', showPaliOverride: true, showTranslationOverride: false });
    const div = c.querySelector<HTMLElement>('.seg')!;
    expect(div.classList.contains('no-pali')).toBe(false);
    expect(div.classList.contains('no-translation')).toBe(true);
    expect(div.querySelector('.translation-line')!.textContent).toBe('Wholesome states');
  });

  it('missing translation for the language (non-commentary) => empty line hidden when pali visible', () => {
    render([seg({ pt: '' })] as any, c);
    const tl = c.querySelector<HTMLElement>('.translation-line')!;
    expect(tl.textContent).toBe('');
    expect(tl.style.display).toBe('none');
  });

  describe('commentary translation text selection', () => {
    const s = seg({ en: 'EN text', pt: 'PT text', es: 'ES text' });
    const text = (opts: any, sg: any = s) => {
      render([sg] as any, c, { isCommentary: true, ...opts });
      return c.querySelector<HTMLElement>('.translation-line')!;
    };

    it('en + pali visible: no translation text, class no-translation, line hidden', () => {
      const tl = text({ effectiveLang: 'en', showPaliOverride: true, showTranslationOverride: false });
      expect(tl.textContent).toBe('');
      expect(tl.style.display).toBe('none');
      expect(c.querySelector('.seg')!.classList.contains('no-translation')).toBe(true);
    });

    it('en + pali visible + translation requested still uses no-translation (isCommentary && en && showPali)', () => {
      const tl = text({ effectiveLang: 'en', showPaliOverride: true, showTranslationOverride: true });
      expect(tl.textContent).toBe('');
      expect(c.querySelector('.seg')!.classList.contains('no-translation')).toBe(true);
    });

    it('en with pali hidden and translation shown: shows seg.en, then falls back to seg.pali, then empty', () => {
      let tl = text({ effectiveLang: 'en', showPaliOverride: false, showTranslationOverride: true });
      expect(tl.textContent).toContain('EN text');
      tl = text({ effectiveLang: 'en', showPaliOverride: false, showTranslationOverride: true }, seg({ en: '', pali: 'PALI only' }));
      expect(tl.textContent).toContain('PALI only');
      tl = text({ effectiveLang: 'en', showPaliOverride: false, showTranslationOverride: true }, seg({ en: '', pali: '' }));
      expect(tl.textContent).toBe('☆');
      expect(tl.style.display).not.toBe('none');
    });

    it('en with pali hidden and translation hidden: nothing', () => {
      const tl = text({ effectiveLang: 'en', showPaliOverride: false, showTranslationOverride: false });
      expect(tl.textContent).toBe('☆');
      expect(c.querySelector('.seg')!.classList.contains('no-translation')).toBe(true);
      expect(c.querySelector('.seg')!.classList.contains('no-pali')).toBe(true);
    });

    it('es: seg.es, falling back to seg.pt, then empty', () => {
      let tl = text({ effectiveLang: 'es', showPaliOverride: true, showTranslationOverride: true });
      expect(tl.textContent).toBe('ES text');
      tl = text({ effectiveLang: 'es', showPaliOverride: true, showTranslationOverride: true }, seg({ es: '', pt: 'PT fallback' }));
      expect(tl.textContent).toBe('PT fallback');
      tl = text({ effectiveLang: 'es', showPaliOverride: true, showTranslationOverride: true }, seg({ es: '', pt: '' }));
      expect(tl.textContent).toBe('');
      expect(tl.style.display).toBe('none');
    });

    it('pt: seg.pt or empty (no fallback to es)', () => {
      let tl = text({ effectiveLang: 'pt', showPaliOverride: true, showTranslationOverride: true });
      expect(tl.textContent).toBe('PT text');
      tl = text({ effectiveLang: 'pt', showPaliOverride: true, showTranslationOverride: true }, seg({ pt: '', es: 'ES only' }));
      expect(tl.textContent).toBe('');
    });

    it('translation HTML is injected as markup', () => {
      const tl = text({ effectiveLang: 'pt', showPaliOverride: true, showTranslationOverride: true }, seg({ pt: 'a <i>b</i>' }));
      expect(tl.querySelector('i')!.textContent).toBe('b');
    });
  });

  describe('bookmark button', () => {
    it('lives in the pali line when pali is visible and shows ★/☆ from isBookmarked; has localized title', () => {
      render([seg({ id: 1 }), seg({ id: 2 })] as any, c, { isBookmarked: (id) => id === 2 });
      const btns = c.querySelectorAll<HTMLButtonElement>('.bookmark-toggle');
      expect(btns[0]!.textContent).toBe('☆');
      expect(btns[1]!.textContent).toBe('★');
      expect(btns[0]!.parentElement!.classList.contains('pali-line')).toBe(true);
      expect(btns[0]!.title).toBe(t('bookmarkParagraph', 'en'));
    });

    it('moves into the translation line (and stays visible) when pali is hidden', () => {
      render([seg({ pt: '' })] as any, c, { showPaliOverride: false });
      const btn = c.querySelector<HTMLButtonElement>('.bookmark-toggle')!;
      expect(btn.parentElement!.classList.contains('translation-line')).toBe(true);
      expect((btn.parentElement as HTMLElement).style.display).not.toBe('none');
      expect(c.querySelectorAll('.pali-line .bookmark-toggle')).toHaveLength(0);
    });

    it('click calls onBookmarkToggle(seg) and sets ★ when it returns true, ☆ when false', () => {
      const s1 = seg({ id: 5 });
      const toggle = vi.fn().mockReturnValueOnce(true).mockReturnValueOnce(false);
      render([s1] as any, c, { onBookmarkToggle: toggle });
      const btn = c.querySelector<HTMLButtonElement>('.bookmark-toggle')!;
      expect(btn.textContent).toBe('☆');
      expect(btn.getAttribute('aria-pressed')).toBe('false');
      expect(btn.getAttribute('aria-label')).toBe(btn.title);
      btn.click();
      expect(toggle).toHaveBeenCalledWith(s1);
      expect(btn.textContent).toBe('★');
      expect(btn.getAttribute('aria-pressed')).toBe('true');
      btn.click();
      expect(btn.textContent).toBe('☆');
      expect(btn.getAttribute('aria-pressed')).toBe('false');
      expect(toggle).toHaveBeenCalledTimes(2);
    });

    it('click without onBookmarkToggle leaves the glyph unchanged', () => {
      render([seg()] as any, c, { isBookmarked: () => true });
      const btn = c.querySelector<HTMLButtonElement>('.bookmark-toggle')!;
      btn.click();
      expect(btn.textContent).toBe('★');
    });
  });

  describe('variant-note hover', () => {
    const noted = () =>
      seg({ pali: 'Kusalā <sup class="var-note" data-note="1">2</sup> dhammā <sup class="var-note" data-note="5">x</sup>', notes: ['zero', 'one'] });

    it('mouseenter reports the indexed note text with the event; mouseleave reports null', () => {
      const hover = vi.fn();
      render([noted()] as any, c, { onNoteHover: hover });
      const [first, second] = Array.from(c.querySelectorAll<HTMLElement>('.var-note'));
      const evt = new MouseEvent('mouseenter');
      first!.dispatchEvent(evt);
      expect(hover).toHaveBeenCalledTimes(1);
      expect(hover).toHaveBeenCalledWith(evt, 'one');
      first!.dispatchEvent(new MouseEvent('mouseleave'));
      expect(hover).toHaveBeenLastCalledWith(null);
      // out-of-range index => no note text => no enter callback
      hover.mockClear();
      second!.dispatchEvent(new MouseEvent('mouseenter'));
      expect(hover).not.toHaveBeenCalled();
    });

    it('segments without notes never call the hover callback on enter', () => {
      const hover = vi.fn();
      render([seg({ pali: 'a <sup class="var-note" data-note="0">1</sup>' })] as any, c, { onNoteHover: hover });
      c.querySelector('.var-note')!.dispatchEvent(new MouseEvent('mouseenter'));
      expect(hover).not.toHaveBeenCalled();
    });

    it('works with no onNoteHover handler (no throw, no side effects)', () => {
      render([noted()] as any, c);
      const el = c.querySelector('.var-note')!;
      el.dispatchEvent(new MouseEvent('mouseenter'));
      el.dispatchEvent(new MouseEvent('mouseleave'));
      expect(c.querySelectorAll('.seg')).toHaveLength(1);
    });
  });
});
