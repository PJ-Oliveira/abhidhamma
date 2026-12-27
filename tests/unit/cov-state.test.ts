import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

async function freshState() {
  vi.resetModules();
  return await import('../../src/state.js');
}

describe('state.ts language auto-detection (detectDefaultLang)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('pt-BR navigator.language -> pt/pt and commentaryMode en+pt', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('pt-BR');
    const { settings } = await freshState();
    expect(settings.translationLang).toBe('pt');
    expect(settings.uiLang).toBe('pt');
    expect(settings.commentaryMode).toBe('en+pt');
  });

  it('is case-insensitive: "ES-mx" -> es/es and commentaryMode en+es', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('ES-mx');
    const { settings } = await freshState();
    expect(settings.translationLang).toBe('es');
    expect(settings.uiLang).toBe('es');
    expect(settings.commentaryMode).toBe('en+es');
  });

  it('other languages (fr-FR) fall back to en/en with commentaryMode en+pt', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('fr-FR');
    const { settings } = await freshState();
    expect(settings.translationLang).toBe('en');
    expect(settings.uiLang).toBe('en');
    expect(settings.commentaryMode).toBe('en+pt');
  });

  it('empty navigator.language falls back to legacy navigator.userLanguage', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('');
    Object.defineProperty(navigator, 'userLanguage', { value: 'pt-PT', configurable: true });
    try {
      const { settings } = await freshState();
      expect(settings.translationLang).toBe('pt');
      expect(settings.commentaryMode).toBe('en+pt');
    } finally {
      delete (navigator as any).userLanguage;
    }
  });

  it('userLanguage "es" is honoured when language is empty', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('');
    Object.defineProperty(navigator, 'userLanguage', { value: 'es-AR', configurable: true });
    try {
      const { settings } = await freshState();
      expect(settings.uiLang).toBe('es');
      expect(settings.commentaryMode).toBe('en+es');
    } finally {
      delete (navigator as any).userLanguage;
    }
  });

  it('both language and userLanguage empty -> en', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('');
    const { settings } = await freshState();
    expect(settings.translationLang).toBe('en');
    expect(settings.uiLang).toBe('en');
  });

  it('navigator undefined (non-browser env) -> en defaults without throwing', async () => {
    vi.stubGlobal('navigator', undefined);
    const { settings } = await freshState();
    expect(settings.translationLang).toBe('en');
    expect(settings.uiLang).toBe('en');
    expect(settings.commentaryMode).toBe('en+pt');
  });

  it('navigator.language getter that throws is swallowed -> en defaults', async () => {
    vi.spyOn(navigator, 'language', 'get').mockImplementation(() => {
      throw new Error('boom');
    });
    const { settings } = await freshState();
    expect(settings.translationLang).toBe('en');
    expect(settings.fontSize).toBe(17);
  });

  it('stored settings override the detected ones, partial stored keeps other defaults', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('pt-BR');
    localStorage.setItem('atp.settings.v1', JSON.stringify({ translationLang: 'es', fontSize: 22 }));
    const { settings } = await freshState();
    expect(settings.translationLang).toBe('es');
    expect(settings.fontSize).toBe(22);
    expect(settings.uiLang).toBe('pt');
    expect(settings.showPali).toBe(true);
  });

  it('a stored non-object settings value (JSON string) is ignored', async () => {
    localStorage.setItem('atp.settings.v1', JSON.stringify('hello'));
    const { settings } = await freshState();
    expect(settings.fontSize).toBe(17);
    expect(settings.showTranslation).toBe(true);
  });

  it('stored "null" settings is ignored (load returns fallback)', async () => {
    localStorage.setItem('atp.settings.v1', 'null');
    const { settings } = await freshState();
    expect(settings.fontSize).toBe(17);
  });
});

describe('state.ts stored settings', () => {
  const stored = async (value: unknown) => {
    localStorage.setItem('atp.settings.v1', JSON.stringify(value));
    return { ...(await freshState()).settings };
  };
  afterEach(() => localStorage.clear());

  it('valid values are used as they are', async () => {
    const mine = { translationLang: 'es', uiLang: 'pt', fontSize: 20, showPali: false, showTranslation: true, commentaryMode: 'es' };
    expect(await stored(mine)).toEqual(mine);
  });

  it('each invalid value is replaced by its default, without losing the others', async () => {
    const got = await stored({ translationLang: 'fr', uiLang: 7, fontSize: '20', showPali: 'yes', showTranslation: false, commentaryMode: 'bogus', extra: 1 });
    expect(got).toEqual({ translationLang: 'en', uiLang: 'en', fontSize: 17, showPali: true, showTranslation: false, commentaryMode: 'en+pt' });
  });

  it.each([[5, 12], [99, 28], [NaN, 17]])('font size %s becomes %s', async (size, expected) => {
    expect((await stored({ fontSize: size })).fontSize).toBe(expected);
  });

  it('a text with neither line shown is never restored', async () => {
    const got = await stored({ showPali: false, showTranslation: false });
    expect(got.showPali || got.showTranslation).toBe(true);
  });

  it.each([['es', 'en+es'], ['pt', 'en+pt'], ['en', 'en+pt']])('without a stored version, %s readers get %s', async (lang, mode) => {
    expect((await stored({ translationLang: lang })).commentaryMode).toBe(mode);
  });

  it.each([['text'], [3], [[1, 2]]])('%j instead of an object gives the defaults', async (value) => {
    expect(await stored(value)).toMatchObject({ translationLang: 'en', fontSize: 17, showPali: true });
  });
});

describe('state.ts persistence helpers', () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => vi.restoreAllMocks());

  it('corrupt JSON in history -> [] and a warning is logged, not thrown', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    localStorage.setItem('atp.history.v1', '{not json');
    const s = await freshState();
    expect(s.getHistory()).toEqual([]);
    expect(warn).toHaveBeenCalled();
  });

  it('wrong-shape (object where array expected) history/bookmarks fall back to []', async () => {
    localStorage.setItem('atp.history.v1', '{"a":1}');
    localStorage.setItem('atp.bookmarks.v1', 'null');
    const s = await freshState();
    expect(s.getHistory()).toEqual([]);
    expect(s.getBookmarks()).toEqual([]);
  });

  it('save failures (quota) are swallowed and warned; in-memory settings still change', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const s = await freshState();
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    s.updateSettings({ fontSize: 25 });
    expect(s.settings.fontSize).toBe(25);
    expect(setItem).toHaveBeenCalledWith('atp.settings.v1', expect.stringContaining('"fontSize":25'));
    expect(warn).toHaveBeenCalled();
    expect(localStorage.getItem('atp.settings.v1')).toBeNull();
  });

  it('pushHistory dedupes by work/part/chunk (moves to front) and caps at 50', async () => {
    const s = await freshState();
    for (let i = 0; i < 55; i++) s.pushHistory({ workId: 'w', partKey: 'p', chunk: i, title: `t${i}` });
    const h = s.getHistory();
    expect(h).toHaveLength(50);
    expect(h[0]!.chunk).toBe(54);
    expect(h[49]!.chunk).toBe(5);
    s.pushHistory({ workId: 'w', partKey: 'p', chunk: 10, title: 'again' });
    const h2 = s.getHistory();
    expect(h2).toHaveLength(50);
    expect(h2[0]).toMatchObject({ chunk: 10, title: 'again' });
    expect(h2.filter((e) => e.chunk === 10)).toHaveLength(1);
    // different part with same chunk is a distinct entry
    s.pushHistory({ workId: 'w', partKey: 'q', chunk: 10, title: 'other part' });
    expect(s.getHistory().filter((e) => e.chunk === 10)).toHaveLength(2);
  });

  it('toggleBookmark adds (true), removes (false) and isBookmarked reflects it per work/part/chunk/seg', async () => {
    const s = await freshState();
    const e = { workId: 'w', partKey: 'p', segId: 3, chunk: 0, snippet: 'x' };
    expect(s.isBookmarked('w', 'p', 0, 3)).toBe(false);
    expect(s.toggleBookmark(e)).toBe(true);
    expect(s.isBookmarked('w', 'p', 0, 3)).toBe(true);
    // ids start again in the next volume of Paṭṭhāna and Yamaka
    expect(s.isBookmarked('w', 'p', 1, 3)).toBe(false);
    expect(s.isBookmarked('w', 'p', 0, 4)).toBe(false);
    expect(s.isBookmarked('w', 'q', 0, 3)).toBe(false);
    expect(s.isBookmarked('v', 'p', 0, 3)).toBe(false);
    expect(s.toggleBookmark({ ...e, segId: 4 })).toBe(true);
    expect(s.getBookmarks().map((b) => b.segId)).toEqual([4, 3]);
    expect(s.toggleBookmark({ ...e, chunk: 1 })).toBe(true);
    expect(s.toggleBookmark(e)).toBe(false);
    expect(s.getBookmarks().map((b) => [b.chunk, b.segId])).toEqual([[1, 3], [0, 4]]);
  });
});
