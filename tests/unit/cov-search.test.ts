import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { t } from '../../src/i18n.js';
import type { SearchHit } from '../../src/types.js';
import { trackListeners } from './cov-shell-helpers.js';
import { searchIndexFiles, searchResponse, type IndexedSegment } from './search-index-helper.js';

let calls: string[];
let tracker: ReturnType<typeof trackListeners>;
let input: HTMLInputElement;
let results: HTMLElement;
let onOpen: ReturnType<typeof vi.fn>;
/** Requests whose address contains this text fail (HTTP or network) or wait. */
let trouble: { http?: string; net?: string; wait?: [string, Promise<void>] };

function install(segments: IndexedSegment[]) {
  const files = searchIndexFiles(segments);
  calls = [];
  trouble = {};
  vi.stubGlobal('fetch', async (url: string) => {
    calls.push(url.replace('data/search/', ''));
    if (trouble.wait && url.includes(trouble.wait[0])) await trouble.wait[1];
    if (trouble.net && url.includes(trouble.net)) throw new TypeError('offline');
    if (trouble.http && url.includes(trouble.http)) return new Response('x', { status: 503 });
    return searchResponse(url, files);
  });
}

async function mount(describeHit?: (hit: SearchHit) => string) {
  vi.resetModules();
  const { initSearchPanel } = await import('../../src/search.js');
  input = document.createElement('input');
  results = document.createElement('div');
  onOpen = vi.fn();
  initSearchPanel(input, results, onOpen as any, describeHit);
  await vi.advanceTimersByTimeAsync(0);
}
const startTyping = (v: string) => {
  input.value = v;
  input.dispatchEvent(new Event('input'));
};
const type = async (v: string) => {
  startTyping(v);
  await vi.advanceTimersByTimeAsync(250);
};
const items = () => Array.from(results.querySelectorAll<HTMLElement>('.side-item')).map((e) => e.textContent);
const search = async (v: string) => {
  await type(v);
  return items();
};
const gate = () => {
  let open!: () => void;
  return [new Promise<void>((r) => (open = r)), () => open()] as const;
};

describe('search.ts', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    tracker = trackListeners();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(async () => {
    (await import('../../src/state.js')).settings.uiLang = 'en';
    tracker.dispose();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('starts with a hint and loads nothing but the index; a blank query shows the hint again', async () => {
    install([{ words: 'citta' }]);
    await mount();
    expect(results.querySelector('p.side-empty')!.textContent).toBe(t('typeToSearch', 'en'));
    await type('   ');
    expect(results.textContent).toBe(t('typeToSearch', 'en'));
    expect(calls).toEqual(['index.json']);
  });

  it('waits 250 ms after the last key; the results are buttons that open the segment', async () => {
    install([{ words: 'citta', segId: 1 }, { words: 'citta', segId: 2, workId: 'x', partKey: 'attha', chunk: 3, snippet: 'second' }, { words: 'cetanā' }]);
    await mount();
    startTyping('cetana');
    await vi.advanceTimersByTimeAsync(249);
    expect(calls).toEqual(['index.json']);
    startTyping('Citta');
    await vi.advanceTimersByTimeAsync(249);
    expect(calls).toEqual(['index.json']);
    await vi.advanceTimersByTimeAsync(1);
    expect(items()).toEqual(['citta', 'second']);
    const second = results.querySelectorAll<HTMLElement>('.side-item')[1]!;
    expect(second.getAttribute('role')).toBe('button');
    second.click();
    expect(onOpen).toHaveBeenCalledWith({ workId: 'x', partKey: 'attha', chunk: 3, segId: 2, snippet: 'second' });
  });

  it('says where each result comes from when it is given a description', async () => {
    install([{ words: 'citta', workId: 'dhs' }]);
    await mount((hit) => `Book ${hit.workId}`);
    await type('citta');
    expect(results.querySelector('.side-item .meta')!.textContent).toBe('Book dhs');
  });

  it('no match, an unknown first letter and a query without words all say so', async () => {
    install([{ words: 'citta' }]);
    await mount();
    for (const query of ['cxyz', 'zeta', '123 ..', '\u0301']) {
      await type(query);
      expect(results.textContent, query).toBe(t('noResults', 'en'));
    }
    expect(calls).toEqual(['index.json', 'tokens_c.json']);
  });

  it('names of built-in object members are ordinary words', async () => {
    install([{ words: 'citta' }]);
    await mount();
    await type('constructor');
    expect(results.textContent).toBe(t('noResults', 'en'));
  });

  it('diacritics may be left out, and exact words come first', async () => {
    install([{ words: 'cittassa' }, { words: 'cittā' }, { words: 'citta' }, { words: 'cittānaṃ' }]);
    await mount();
    expect(await search('citta')).toEqual(['citta', 'cittā', 'cittassa', 'cittānaṃ']);
    expect(await search('CITTĀ')).toEqual(['cittā', 'citta', 'cittānaṃ', 'cittassa']);
  });

  it('longer words come in the same order: typed spelling first, then the same letters with other diacritics', async () => {
    install([{ words: 'kālaṃ' }, { words: 'kalaha' }]);
    await mount();
    expect(await search('kala')).toEqual(['kalaha', 'kālaṃ']);
    expect(await search('kāla')).toEqual(['kālaṃ', 'kalaha']);
  });

  it('a weaker match found later does not replace the better one', async () => {
    install([{ words: 'citta cittassa', snippet: 'both' }, { words: 'cittassa' }]);
    await mount();
    expect(await search('citta')).toEqual(['both', 'cittassa']);
  });

  it('a segment that matches in two ways is listed once, with its best match', async () => {
    install([{ words: 'cittassa' }, { words: 'cittassa citta', snippet: 'both' }]);
    await mount();
    expect(await search('citta')).toEqual(['both', 'cittassa']);
  });

  it('accented and plain letters share a file, which is requested once', async () => {
    install([{ words: 'ārammaṇa' }, { words: 'anicca' }]);
    await mount();
    expect(await search('Arammana')).toEqual(['ārammaṇa']);
    expect(await search('ārammaṇa')).toEqual(['ārammaṇa']);
    expect(await search('anicca')).toEqual(['anicca']);
    expect(calls).toEqual(['index.json', 'tokens_a.json', 'segments_0.json']);
  });

  describe('several words', () => {
    it('lists the segments with all of them, however late they come in the corpus', async () => {
      const many = Array.from({ length: 200 }, () => ({ words: 'citta' }));
      install([...many, { words: 'citta dhamma', snippet: 'both' }, { words: 'dhamma' }]);
      await mount();
      expect(await search('citta dhamma citta')).toEqual(['both']);
    });

    it('without such a segment, lists those with most of them first', async () => {
      install([{ words: 'citta' }, { words: 'rūpa' }, { words: 'dhamma citta', snippet: 'two' }]);
      await mount();
      expect(await search('citta dhamma rūpa')).toEqual(['two', 'citta', 'rūpa']);
    });

    it('single letters count only on their own, and six words are enough', async () => {
      install([{ words: 'citta' }, { words: 'a' }, { words: 'ba ca da ea fa ga', snippet: 'six' }]);
      await mount();
      expect(await search('a citta')).toEqual(['citta']);
      expect(await search('a')).toEqual(['a']);
      expect(await search('ba ca da ea fa ga zz')).toEqual(['six']);
    });
  });

  it('shows 50 results and says how many there are', async () => {
    install(Array.from({ length: 1234 }, (_, n) => ({ words: 'citta', segId: n })));
    await mount();
    expect(await search('citta')).toHaveLength(50);
    expect(results.querySelector('.side-count')!.textContent).toContain('Showing 50 of 1,234 results');
    // only the blocks that hold the 50 results are loaded
    expect(calls.filter((c) => c.startsWith('segments_'))).toHaveLength(25);
  });

  describe('when the index cannot be loaded', () => {
    it.each(['http', 'net'] as const)('%s: says so, which is not "no results", and tries again next time', async (kind) => {
      install([{ words: 'citta' }]);
      trouble[kind] = 'index.json';
      await mount();
      expect(results.textContent).toBe(t('searchUnavailable', 'en'));
      expect(console.warn).toHaveBeenCalled();
      trouble = {};
      expect(await search('citta')).toEqual(['citta']);
    });

    it.each(['tokens_c', 'segments_0'])('the same for %s', async (file) => {
      install([{ words: 'citta' }]);
      await mount();
      trouble.http = file;
      await type('citta');
      expect(results.textContent).toBe(t('searchUnavailable', 'en'));
      trouble = {};
      expect(await search('citta')).toEqual(['citta']);
    });
  });

  describe('a slow answer', () => {
    it('shows that it is loading, and never replaces the results of a newer query', async () => {
      install([{ words: 'citta' }, { words: 'dhamma' }]);
      await mount();
      const [wait, open] = gate();
      trouble.wait = ['tokens_c', wait];
      await type('citta');
      expect(results.textContent).toBe(t('loading', 'en'));
      expect(await search('dhamma')).toEqual(['dhamma']);
      open();
      await vi.advanceTimersByTimeAsync(0);
      expect(items()).toEqual(['dhamma']);
    });

    it('that fails does not replace them either', async () => {
      install([{ words: 'citta' }, { words: 'dhamma' }]);
      await mount();
      const [wait, open] = gate();
      trouble = { wait: ['tokens_c', wait], net: 'tokens_c' };
      await type('citta');
      expect(await search('dhamma')).toEqual(['dhamma']);
      open();
      await vi.advanceTimersByTimeAsync(0);
      expect(items()).toEqual(['dhamma']);
    });

    it('for the index: a query typed meanwhile is the one answered', async () => {
      install([{ words: 'citta' }]);
      const [wait, open] = gate();
      trouble.wait = ['index', wait];
      await mount();
      await type('citta');
      open();
      await vi.advanceTimersByTimeAsync(0);
      expect(items()).toEqual(['citta']);
    });
  });

  it('a change of interface language renews the hint, the messages and the count', async () => {
    install(Array.from({ length: 60 }, () => ({ words: 'citta' })));
    await mount();
    const { settings } = await import('../../src/state.js');
    const change = async (lang: 'pt' | 'es') => {
      settings.uiLang = lang;
      window.dispatchEvent(new Event('languageChanged'));
      await vi.advanceTimersByTimeAsync(0);
    };
    await change('pt');
    expect(results.textContent).toBe(t('typeToSearch', 'pt'));
    await type('cxyz');
    await change('es');
    expect(results.textContent).toBe(t('noResults', 'es'));
    await type('citta');
    await change('pt');
    expect(results.querySelector('.side-count')!.textContent).toContain('Mostrando 50 de 60 resultados');
  });
});
