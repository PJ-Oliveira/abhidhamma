import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import * as fs from 'node:fs';
import * as path from 'node:path';

const DOM_HTML = fs.readFileSync(path.resolve(__dirname, '../setup/dom.html'), 'utf8');

type AnyObj = Record<string, any>;

interface Setup {
  core?: AnyObj | null | 'fail' | 'reject';
  common?: AnyObj | 'fail' | 'reject';
}

const registered: Array<[string, EventListenerOrEventListenerObject]> = [];
const origAdd = window.addEventListener.bind(window);

function makeFetch(s: Setup) {
  return vi.fn(async (url: string) => {
    if (String(url).includes('pali_core.json')) {
      if (s.core === 'reject') throw new Error('core network down');
      if (s.core === 'fail' || s.core === undefined || s.core === null) {
        return { ok: false, status: 404, json: async () => ({}) };
      }
      return { ok: true, status: 200, json: async () => s.core };
    }
    if (String(url).includes('common_pali.json')) {
      if (s.common === 'reject') throw new Error('common network down');
      if (s.common === 'fail' || s.common === undefined) {
        return { ok: false, status: 500, json: async () => ({}) };
      }
      return { ok: true, status: 200, json: async () => s.common };
    }
    throw new Error('unexpected url ' + url);
  });
}

async function fresh(s: Setup) {
  vi.resetModules();
  const fetchMock = makeFetch(s);
  vi.stubGlobal('fetch', fetchMock);
  const dict = await import('../../src/dictionary.js');
  const { settings } = await import('../../src/state.js');
  settings.uiLang = 'en';
  settings.translationLang = 'en';
  return { dict, settings, fetchMock };
}

function mkSense(id: string, extra: AnyObj = {}) {
  return { id, en: id + '-en', pt: id + '-pt', es: id + '-es', ...extra };
}

const CORE = {
  entries: [
    {
      h: 'Citta / Ceto',
      freq: 90,
      pct: 0.9,
      usage: 'psychology',
      senses: [
        mkSense('citta_1', {
          pos: 'nt.',
          grammar: 'a-stem',
          root: 'CIT',
          syn: 'mano',
          ant: 'acitta',
          en: 'mind; heart',
          pt: 'mente; coração',
          es: 'mente; corazón',
        }),
        mkSense('citta_2', { root: 'NOPE' }),
      ],
    },
    { h: 'kusala', freq: 80, pct: 0.8, senses: [mkSense('kusala_1', { pos: 'adj.', en: 'wholesome; skilful', pt: 'hábil; salutar', es: 'hábil; saludable', syn: 'puñña', grammar: 'adj.' })] },
    { h: 'dhamma', freq: 120, pct: 1.2, senses: [mkSense('dhamma_1', { pos: 'm.', en: 'phenomenon; state', pt: 'fenômeno; estado', es: 'fenómeno; estado', root: 'DHR' })] },
    { h: 'dhammapada', freq: 5, pct: 0.05, senses: [mkSense('dhammapada_1')] },
    { h: 'dhammacakka', freq: 7, pct: 0.07, senses: [mkSense('dhammacakka_1')] },
    { h: 'dup', freq: 1, pct: 0.01, senses: [mkSense('dup_first')] },
    { h: 'DUP', freq: 2, pct: 0.02, senses: [mkSense('dup_second')] },
    { h: 'nosense', freq: 3, pct: 0.03, senses: [] },
    { h: 'bare', freq: 4, pct: 0.04, senses: [mkSense('bare_1')] },
    { h: 'x', freq: 9, pct: 0.09, senses: [mkSense('x_1')] },
  ],
  roots: {
    CIT: { en: 'to think', pt: 'pensar', es: 'pensar', sanskrit: 'cit', sanskrit_en: 'to perceive' },
    DHR: { en: 'to bear', pt: 'sustentar', es: 'sostener' },
    SK: { en: 'to go', pt: 'ir', es: 'ir', sanskrit: 'gam' },
  },
  forms: {
    kusaladhammā: 'kusala+dhamma+kusala+nosense+missing',
    barecomp: 'bare+dhamma',
    dhammaso: 'dhamma',
    ghostform: 'nothere',
    plusonly: '+',
    constructor: 'kusala',
  },
};

const COMMON = {
  entries: [
    { h: 'Namo', pos: 'indec', freq: 50, en: 'Homage', pt: 'Homenagem', es: 'Homenaje', root: 'nam', syn: ['vandana', 'pūjā'], usage: 'invocation' },
    { h: 'ceto', pos: 'nt.', freq: 7, en: 'DROPPED', pt: 'x', es: 'x' },
    { h: 'sabbaññū', en: 'omniscient', pt: 'onisciente', es: 'omnisciente' },
    { h: 'yathā / yathāpi', freq: 3, en: 'as', pt: 'como', es: 'como', syn: [] },
    { h: 'namassati', freq: 0, en: 'pays homage', pt: 'presta homenagem', es: 'rinde homenaje' },
  ],
};

let activeFresh: Awaited<ReturnType<typeof fresh>> | null = null;

beforeEach(() => {
  document.body.innerHTML = DOM_HTML;
  window.addEventListener = ((type: string, fn: any, opts?: any) => {
    registered.push([type, fn]);
    return origAdd(type, fn, opts);
  }) as any;
  document.documentElement.style.removeProperty('--panel-w');
  history.replaceState(null, '', '/');
});

afterEach(() => {
  for (const [type, fn] of registered) window.removeEventListener(type, fn);
  registered.length = 0;
  window.addEventListener = origAdd as any;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  activeFresh = null;
});

describe('normalizePali (exact candidate lists, order matters for lookup precedence)', () => {
  const table: Array<[string, string[]]> = [
    // suppletive
    ['so', ['so', 'ta']],
    ['tato', ['tato', 'ta', 'tata']],
    ['bhikkhave', ['bhikkhave', 'bhikkhu', 'bhikkhava']],
    ['nti', ['nti', 'ti']],
    ['neva', ['neva', 'eva']],
    ['constructor', ['constructor']],
    ['toString', ['toString']],
    ['hasOwnProperty', ['hasOwnProperty']],
    // -o
    ['paccayo', ['paccayo', 'paccaya']],
    // -ānaṃ
    ['dhammānaṃ', ['dhammānaṃ', 'dhamma', 'dhammā', 'dhammāna']],
    ['bānaṃ', ['bānaṃ', 'bāna']],
    // -aṃ
    ['jhānaṃ', ['jhānaṃ', 'jha', 'jhā', 'jhāna']],
    ['akaṃ', ['akaṃ']],
    // -iyā
    ['jātiyā', ['jātiyā', 'jāti', 'jātiya']],
    ['diyā', ['diyā', 'diya']],
    // -ā
    ['dhammā', ['dhammā', 'dhamma']],
    ['abā', ['abā']],
    ['kā', ['kā']],
    // -e
    ['ārammaṇe', ['ārammaṇe', 'ārammaṇa']],
    ['abe', ['abe']],
    // -ena
    ['paccayena', ['paccayena', 'paccaya']],
    ['abena', ['abena']],
    // -ū
    ['hetū', ['hetū', 'hetu']],
    ['dū', ['dū']],
    // -tīti
    ['hotīti', ['hotīti', 'hoti']],
    ['atīti', ['atīti']],
    // -nti
    ['uppajjanti', ['uppajjanti', 'uppajjati']],
    ['anti', ['anti', 'ati']],
    // -ehi
    ['dhammehi', ['dhammehi', 'dhamma']],
    ['abehi', ['abehi']],
    // -ūhi
    ['dhātūhi', ['dhātūhi', 'dhātu']],
    ['abūhi', ['abūhi']],
    // -esaṃ
    ['sabbesaṃ', ['sabbesaṃ', 'sabbesa', 'sabba']],
    ['abesaṃ', ['abesaṃ', 'abesa']],
    // -āya
    ['vedanāya', ['vedanāya', 'vedanā', 'vedana']],
    ['abāya', ['abāya']],
    // -ī
    ['uppajjissatī', ['uppajjissatī', 'uppajjissati']],
    ['abī', ['abī']],
    // na-prefix
    ['nadhamma', ['nadhamma', 'dhamma']],
    ['nahet', ['nahet']],
    ['nahetu', ['nahetu', 'hetu']],
    ['naārammaṇe', ['naārammaṇe', 'naārammaṇa', 'ārammaṇe', 'ārammaṇa']],
    ['nadhammā', ['nadhammā', 'nadhamma', 'dhammā', 'dhamma']],
    ['napaccayo', ['napaccayo', 'napaccaya', 'paccayo', 'paccaya']],
    ['napaccayena', ['napaccayena', 'napaccaya', 'paccayena', 'paccaya']],
    ['nadhammehi', ['nadhammehi', 'nadhamma', 'dhammehi', 'dhamma']],
    ['nadhammānaṃ', ['nadhammānaṃ', 'nadhamma', 'nadhammā', 'nadhammāna', 'dhammānaṃ', 'dhamma']],
    ['nakena', ['nakena', 'naka', 'kena']],
    ['nakehi', ['nakehi', 'naka', 'kehi']],
    ['nabānaṃ', ['nabānaṃ', 'naba', 'nabā', 'nabāna', 'bānaṃ']],
    // neva-prefix
    ['nevabcd', ['nevabcd']],
    ['nevabcde', ['nevabcde', 'nevabcda', 'bcde', 'bcda']],
    ['nevadassanena', ['nevadassanena', 'nevadassana', 'dassanena', 'dassana']],
    ['nevadhammā', ['nevadhammā', 'nevadhamma', 'dhammā', 'dhamma']],
    ['nevapaccayo', ['nevapaccayo', 'nevapaccaya', 'paccayo', 'paccaya']],
    ['nevadhammehi', ['nevadhammehi', 'nevadhamma', 'dhammehi', 'dhamma']],
    ['nevakena', ['nevakena', 'nevaka', 'kena']],
    ['nevakehi', ['nevakehi', 'nevaka', 'kehi']],
    // no rule at all
    ['citta', ['citta']],
  ];
  it.each(table)('%s -> %j', async (token, expected) => {
    const { dict } = await fresh({});
    expect(dict.normalizePali(token)).toEqual(expected);
  });
});

describe('loader and lookupPali', () => {
  it('loads core + common once for concurrent calls; alt-form headwords index both forms; common entries colliding with core are dropped; first duplicate headword wins', async () => {
    const f = await fresh({ core: CORE, common: COMMON });
    const [a, b] = await Promise.all([f.dict.lookupPali('ceto'), f.dict.lookupPali('citta')]);
    expect(f.fetchMock).toHaveBeenCalledTimes(2);
    expect(f.fetchMock.mock.calls.map((c) => c[0])).toEqual([
      'data/dictionary/pali_core.json',
      'data/dictionary/common_pali.json',
    ]);
    expect(a).toBe(CORE.entries[0] ? (a as any) : null);
    expect((a as any).h).toBe('Citta / Ceto');
    expect((b as any).h).toBe('Citta / Ceto');
    // the colliding common entry ('ceto') was dropped, so no DROPPED meaning is reachable
    expect(JSON.stringify(a)).not.toContain('DROPPED');
    // duplicate headword: first entry wins on exact lookup
    const dup = (await f.dict.lookupPali('DUP')) as any;
    expect(dup.senses[0].id).toBe('dup_first');
    // subsequent call reuses cache (no refetch)
    await f.dict.lookupPali('kusala');
    expect(f.fetchMock).toHaveBeenCalledTimes(2);
  });

  it('missing entries/roots/forms keys in core payload default to empty and common still serves', async () => {
    const f = await fresh({ core: {}, common: COMMON });
    expect(await f.dict.lookupPali('citta')).toBeNull();
    expect(((await f.dict.lookupPali('namo')) as any).en).toBe('Homage');
  });

  it('core non-ok response is skipped silently (no warn) and common alone makes the dictionary ready', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const f = await fresh({ core: 'fail', common: COMMON });
    expect(((await f.dict.lookupPali('Namo')) as any).pos).toBe('indec');
    expect(warn).not.toHaveBeenCalled();
  });

  it('core fetch rejection is logged with the scope prefix and error; common still loads', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const f = await fresh({ core: 'reject', common: COMMON });
    expect(((await f.dict.lookupPali('namo')) as any).h).toBe('Namo');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toBe('[dictionary] dicionário rigoroso (pali_core.json) não disponível');
    expect((warn.mock.calls[0]![1] as Error).message).toBe('core network down');
  });

  it('common non-ok (HTTP 500) is logged as HTTP error; core alone still serves lookups', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const f = await fresh({ core: CORE, common: 'fail' });
    expect(((await f.dict.lookupPali('kusala')) as any).h).toBe('kusala');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toBe('[dictionary] dicionário de palavras comuns não disponível');
    expect((warn.mock.calls[0]![1] as Error).message).toBe('HTTP 500');
  });

  it('common fetch rejection is logged', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const f = await fresh({ core: CORE, common: 'reject' });
    expect(((await f.dict.lookupPali('kusala')) as any).h).toBe('kusala');
    expect((warn.mock.calls[0]![1] as Error).message).toBe('common network down');
  });

  it('when both sources fail the dictionary is not ready and the next lookup retries the loading', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const f = await fresh({ core: 'fail', common: 'fail' });
    expect(await f.dict.lookupPali('citta')).toBeNull();
    expect(f.fetchMock).toHaveBeenCalledTimes(2);
    expect(await f.dict.lookupPali('citta')).toBeNull();
    expect(f.fetchMock).toHaveBeenCalledTimes(4);
  });

  it('empty / punctuation-only input returns null; quotes and punctuation are stripped; case and NFC are normalised', async () => {
    const f = await fresh({ core: CORE, common: COMMON });
    expect(await f.dict.lookupPali('')).toBeNull();
    expect(await f.dict.lookupPali('  ..,;:!?()[]"«»“”‘’—–-  ')).toBeNull();
    expect(((await f.dict.lookupPali(' “KUSALA”, ')) as any).h).toBe('kusala');
    // decomposed input (a + combining macron) is NFC-normalised before lookup
    const decomposed = 'ceto'; // plain
    expect(((await f.dict.lookupPali(decomposed)) as any).h).toBe('Citta / Ceto');
    const nfd = 'dhamma'.normalize('NFD');
    expect(((await f.dict.lookupPali(nfd)) as any).h).toBe('dhamma');
    const skt = 'sabbaññū'.normalize('NFD');
    expect(((await f.dict.lookupPali(skt)) as any).h).toBe('sabbaññū');
  });

  it('single-character input only does an exact core headword lookup', async () => {
    const f = await fresh({ core: CORE, common: COMMON });
    expect(((await f.dict.lookupPali('x')) as any).h).toBe('x');
    expect(await f.dict.lookupPali('q')).toBeNull();
  });

  it('phase 1: candidate-normalised exact headword (inflection -> lemma) and suppletive forms', async () => {
    const f = await fresh({ core: CORE, common: COMMON });
    expect(((await f.dict.lookupPali('dhammā')) as any).h).toBe('dhamma');
    expect(((await f.dict.lookupPali('dhammehi')) as any).h).toBe('dhamma');
    expect(((await f.dict.lookupPali('dhammānaṃ')) as any).h).toBe('dhamma');
  });

  it('phase 2: formsMap target resolves non-compound targets and compound (+) targets; unknown targets fall through; own-property guard blocks prototype keys', async () => {
    const f = await fresh({ core: CORE, common: COMMON });
    expect(((await f.dict.lookupPali('dhammaso')) as any).h).toBe('dhamma');
    // 'constructor' is an own key of forms here and maps to kusala
    expect(((await f.dict.lookupPali('constructor')) as any).h).toBe('kusala');
    // a prototype key that is NOT an own property must not resolve to anything
    expect(await f.dict.lookupPali('toString')).toBeNull();
    expect(await f.dict.lookupPali('valueOf')).toBeNull();
    expect(await f.dict.lookupPali('hasOwnProperty')).toBeNull();
    // target headword missing -> null from resolver, lookup continues and ends null
    expect(await f.dict.lookupPali('ghostform')).toBeNull();
    // '+' only: parts empty => composite with no sense lines
    const plus = (await f.dict.lookupPali('plusonly')) as any;
    expect(plus.senses).toHaveLength(1);
    expect(plus.senses[0].grammar).toBe('');
    expect(plus.senses[0].en).toBe('');
  });

  it('compound targets build a synthetic entry: summary sense + one sense per distinct known part, copying only defined optional fields', async () => {
    const f = await fresh({ core: CORE, common: COMMON });
    const e = (await f.dict.lookupPali('kusaladhammā')) as any;
    expect(e.h).toBe('kusaladhammā');
    expect(e.freq).toBe(1);
    expect(e.pct).toBe(0);
    expect(e.senses.map((s: any) => s.id)).toEqual(['kusaladhammā_comp', 'kusala', 'dhamma']);
    // summary: parts w/ gloss (first ';' segment trimmed), missing entry and sense-less entry -> bare part name
    expect(e.senses[0]).toEqual({
      id: 'kusaladhammā_comp',
      pos: 'comp.',
      grammar: 'kusala + dhamma + kusala + nosense + missing',
      en: 'kusala (wholesome) + dhamma (phenomenon) + kusala (wholesome) + nosense + missing',
      pt: 'kusala (hábil) + dhamma (fenômeno) + kusala (hábil) + nosense + missing',
      es: 'kusala (hábil) + dhamma (fenómeno) + kusala (hábil) + nosense + missing',
    });
    // part sense copies: all optional fields present for kusala
    expect(e.senses[1]).toEqual({
      id: 'kusala',
      en: 'wholesome; skilful',
      pt: 'hábil; salutar',
      es: 'hábil; saludable',
      pos: 'adj.',
      grammar: 'adj.',
      syn: 'puñña',
    });
    // dhamma has pos + root but no grammar/syn/ant
    expect(e.senses[2]).toEqual({
      id: 'dhamma',
      en: 'phenomenon; state',
      pt: 'fenômeno; estado',
      es: 'fenómeno; estado',
      pos: 'm.',
      root: 'DHR',
    });
    // bare + dhamma: bare has no optional fields at all
    const b = (await f.dict.lookupPali('barecomp')) as any;
    expect(b.senses[1]).toEqual({ id: 'bare', en: 'bare_1-en', pt: 'bare_1-pt', es: 'bare_1-es' });
    expect(Object.keys(b.senses[1]).sort()).toEqual(['en', 'es', 'id', 'pt']);
  });

  it('compound with ant on a part copies ant too', async () => {
    const core = {
      entries: [{ h: 'aa', freq: 1, pct: 1, senses: [mkSense('aa_1', { ant: 'bb', root: 'R', syn: 's', grammar: 'g', pos: 'p' })] }],
      forms: { aacomp: 'aa+aa' },
    };
    const f = await fresh({ core, common: 'fail' });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const e = (await f.dict.lookupPali('aacomp')) as any;
    expect(e.senses).toHaveLength(2); // duplicate part appears once
    expect(e.senses[1]).toEqual({ id: 'aa', en: 'aa_1-en', pt: 'aa_1-pt', es: 'aa_1-es', pos: 'p', grammar: 'g', root: 'R', syn: 's', ant: 'bb' });
  });

  it('phase 3: exact match in common dict via any alt form; dictionary order resolves duplicates', async () => {
    const f = await fresh({ core: CORE, common: COMMON });
    expect(((await f.dict.lookupPali('yathāpi')) as any).h).toBe('yathā / yathāpi');
    expect(((await f.dict.lookupPali('yathā')) as any).h).toBe('yathā / yathāpi');
  });

  it('phase 4: inflected prefix match picks the LONGEST core headword (>=4 chars) regardless of array order; short headwords never match', async () => {
    const core = {
      entries: [
        { h: 'abcdef', freq: 1, pct: 0, senses: [mkSense('long')] },
        { h: 'abcd', freq: 99, pct: 0, senses: [mkSense('short')] },
        { h: 'abcdefgh', freq: 1, pct: 0, senses: [mkSense('longest')] },
        { h: 'abc', freq: 500, pct: 0, senses: [mkSense('tiny')] },
        { h: 'zzzz', freq: 1, pct: 0, senses: [mkSense('z')] },
        { h: 'abcdefg', freq: 1, pct: 0, senses: [mkSense('mid')] },
      ],
    };
    const f = await fresh({ core, common: 'fail' });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(((await f.dict.lookupPali('abcdefghxyz')) as any).senses[0].id).toBe('longest');
    expect(((await f.dict.lookupPali('abcdefxyz')) as any).senses[0].id).toBe('long');
    expect(((await f.dict.lookupPali('abcdxyz')) as any).senses[0].id).toBe('short');
    // 'abcxyz': 'abc' is shorter than 4 chars -> not a phase-4 match; phase 5 prefix: headword starts with 'abcxyz'? no
    expect(await f.dict.lookupPali('abcxyz')).toBeNull();
  });

  it('phase 4 also tries the normalised candidates (inflection of an a-stem in a longer compound)', async () => {
    const core = { entries: [{ h: 'dhamm', freq: 1, pct: 0, senses: [mkSense('stem')] }] };
    const f = await fresh({ core, common: 'fail' });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    // candidate 'dhammā' -> 'dhamma'; 'dhamma'.startsWith('dhamm')
    expect(((await f.dict.lookupPali('dhammā')) as any).senses[0].id).toBe('stem');
  });

  it('phase 5: headword starting with the typed prefix (>=3 chars); highest freq wins irrespective of order; 2-char input does not prefix-search', async () => {
    const core = {
      entries: [
        { h: 'pubbaka', freq: 5, pct: 0, senses: [mkSense('lowfirst')] },
        { h: 'pubbakata', freq: 50, pct: 0, senses: [mkSense('high')] },
        { h: 'pubbakarana', freq: 10, pct: 0, senses: [mkSense('mid')] },
        { h: 'pubbe', freq: 1, pct: 0, senses: [mkSense('pe')] },
      ],
    };
    const f = await fresh({ core, common: 'fail' });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(((await f.dict.lookupPali('pubb')) as any).senses[0].id).toBe('high');
    expect(((await f.dict.lookupPali('pu')) as any)).toBeNull();
  });

  it('phase 6: common fallback by q.startsWith(f), f.startsWith(q) with q>=3 chars; 2-char prefix is rejected', async () => {
    const f = await fresh({ core: { entries: [] }, common: COMMON });
    // query starts with common headword 'yathā'
    expect(((await f.dict.lookupPali('yathāvā')) as any).h).toBe('yathā / yathāpi');
    // common headword starts with query (>=3)
    expect(((await f.dict.lookupPali('sabba')) as any).h).toBe('sabbaññū');
    // 2-char prefix of 'sabbaññū' must not match
    expect(await f.dict.lookupPali('sa')).toBeNull();
    // no relation
    expect(await f.dict.lookupPali('qqqq')).toBeNull();
  });

  it('phase 6 only runs after core phases: exact core hit beats common prefix', async () => {
    const f = await fresh({ core: CORE, common: COMMON });
    expect(((await f.dict.lookupPali('kusala')) as any).senses[0].id).toBe('kusala_1');
  });
});

describe('showWordInDictionaryPanel', () => {
  function styleSetterSpy(el: HTMLElement) {
    const sets: number[] = [];
    Object.defineProperty(el, 'scrollTop', { configurable: true, get: () => 0, set: (v) => sets.push(v) });
    return sets;
  }

  it('ignores words that are empty after punctuation stripping (DOM untouched)', async () => {
    const { dict } = await fresh({});
    const sp = document.getElementById('side-panel')!;
    sp.classList.add('collapsed');
    const input = document.getElementById('dict-search') as HTMLInputElement;
    input.value = 'orig';
    dict.showWordInDictionaryPanel('  .,;:!?()[]"«»“”‘’—–-  ');
    expect(sp.classList.contains('collapsed')).toBe(true);
    expect(input.value).toBe('orig');
  });

  it('without init: expands a collapsed panel using saved width (min 120), switches rail/panel, fills #dict-search, dispatches input, resets scroll', async () => {
    const { dict } = await fresh({});
    const sp = document.getElementById('side-panel')!;
    const sets = styleSetterSpy(sp);
    sp.classList.add('collapsed');
    document.getElementById('panel-collapse')!.textContent = '›';
    localStorage.setItem('panelW', '50');
    const input = document.getElementById('dict-search') as HTMLInputElement;
    const onInput = vi.fn();
    input.addEventListener('input', onInput);
    dict.showWordInDictionaryPanel('  “Citta,” ');
    expect(document.documentElement.style.getPropertyValue('--panel-w')).toBe('120px');
    expect(sp.classList.contains('collapsed')).toBe(false);
    expect(document.getElementById('panel-collapse')!.textContent).toBe('‹');
    expect(input.value).toBe('Citta');
    expect(onInput).toHaveBeenCalledTimes(1);
    expect(sets).toEqual([0]);
    const activeRails = Array.from(document.querySelectorAll('.rail-btn.active')).map((b) => (b as HTMLElement).dataset.panel);
    expect(activeRails).toEqual(['dictionary']);
    const activePanels = Array.from(document.querySelectorAll('.panel.active')).map((p) => p.id);
    expect(activePanels).toEqual(['panel-dictionary']);
  });

  it('collapsed panel with a larger saved width uses it; with none saved the stylesheet decides', async () => {
    const { dict } = await fresh({});
    const sp = document.getElementById('side-panel')!;
    sp.classList.add('collapsed');
    localStorage.setItem('panelW', '333');
    dict.showWordInDictionaryPanel('citta');
    expect(document.documentElement.style.getPropertyValue('--panel-w')).toBe('333px');
    sp.classList.add('collapsed');
    localStorage.removeItem('panelW');
    dict.showWordInDictionaryPanel('citta');
    expect(document.documentElement.style.getPropertyValue('--panel-w')).toBe('');
  });

  it('collapsed panel without the collapse button still expands; non-collapsed panel is not touched', async () => {
    const { dict } = await fresh({});
    const sp = document.getElementById('side-panel')!;
    document.getElementById('panel-collapse')!.remove();
    sp.classList.add('collapsed');
    dict.showWordInDictionaryPanel('citta');
    expect(sp.classList.contains('collapsed')).toBe(false);
    document.documentElement.style.removeProperty('--panel-w');
    dict.showWordInDictionaryPanel('citta');
    expect(document.documentElement.style.getPropertyValue('--panel-w')).toBe('');
  });

  it('missing #side-panel and missing input: no throw, rail/panel state still switched', async () => {
    const { dict } = await fresh({});
    document.getElementById('dict-search')!.remove();
    document.getElementById('side-panel')!.remove();
    dict.showWordInDictionaryPanel('citta');
    expect(Array.from(document.querySelectorAll('.rail-btn.active')).map((b) => (b as HTMLElement).dataset.panel)).toEqual(['dictionary']);
  });

  it('after initDictionaryPanel the registered input and render function are used directly (no input event)', async () => {
    const f = await fresh({ core: CORE, common: COMMON });
    const input = document.createElement('input');
    const results = document.createElement('div');
    document.body.append(input, results);
    f.dict.initDictionaryPanel(input, results);
    await vi.waitFor(() => expect(results.querySelector('.dict-hint')!.textContent).toBe('Type to search.'));
    const onInput = vi.fn();
    input.addEventListener('input', onInput);
    f.dict.showWordInDictionaryPanel('dhamma');
    expect(input.value).toBe('dhamma');
    expect(onInput).not.toHaveBeenCalled();
    expect(results.querySelector('.headword')!.firstChild!.textContent).toBe('dhamma');
    // the default #dict-search is not the one that was written to
    expect((document.getElementById('dict-search') as HTMLInputElement).value).toBe('');
  });
});

describe('initDictionaryPanel rendering', () => {
  async function mount(s: Setup = { core: CORE, common: COMMON }, uiLang: 'en' | 'pt' | 'es' = 'en', trLang: 'en' | 'pt' | 'es' = 'en') {
    const f = await fresh(s);
    f.settings.uiLang = uiLang;
    f.settings.translationLang = trLang;
    const input = document.createElement('input');
    const results = document.createElement('div');
    document.body.append(input, results);
    f.dict.initDictionaryPanel(input, results);
    await f.dict.lookupPali('citta'); // wait for loading
    return { ...f, input, results };
  }
  const type = (input: HTMLInputElement, v: string) => {
    input.value = v;
    input.dispatchEvent(new Event('input'));
  };
  const heads = (r: HTMLElement) => Array.from(r.querySelectorAll('.dict-entry > .headword')).map((h) => h.firstChild!.textContent);

  it('shows "not ready" hint immediately, then the type-to-search hint once data loads', async () => {
    const f = await fresh({ core: CORE, common: COMMON });
    const input = document.createElement('input');
    const results = document.createElement('div');
    document.body.append(input, results);
    f.settings.uiLang = 'pt';
    f.dict.initDictionaryPanel(input, results);
    expect(results.children).toHaveLength(1);
    expect(results.firstElementChild!.className).toBe('dict-hint');
    expect(results.textContent).toBe('Carregando…');
    await vi.waitFor(() => expect(results.textContent).toBe('Digite para pesquisar.'));
  });

  it('says so when loading fails, and the next search tries again', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const f = await fresh({ core: 'fail', common: 'fail' });
    const input = document.createElement('input');
    const results = document.createElement('div');
    document.body.append(input, results);
    f.dict.initDictionaryPanel(input, results);
    expect(results.textContent).toBe('Loading…');
    await vi.waitFor(() => expect(results.textContent).toBe('Could not load. Check your connection and try again.'));
    const before = f.fetchMock.mock.calls.length;
    type(input, 'citta');
    expect(results.textContent).toBe('Loading…');
    await vi.waitFor(() => expect(results.textContent).toBe('Could not load. Check your connection and try again.'));
    expect(f.fetchMock.mock.calls.length).toBeGreaterThan(before);
  });

  it('empty query (also punctuation-only) shows the type-to-search hint in each UI language', async () => {
    const m = await mount({ core: CORE, common: COMMON }, 'es');
    type(m.input, '');
    expect(m.results.textContent).toBe('Escribe para buscar.');
    type(m.input, ' ?! ');
    expect(m.results.textContent).toBe('Escribe para buscar.');
    expect(m.results.querySelectorAll('.dict-entry')).toHaveLength(0);
  });

  it('no match anywhere shows the no-results hint', async () => {
    const m = await mount();
    type(m.input, 'qqqqqq');
    expect(m.results.innerHTML).toBe('<p class="dict-hint">No results found.</p>');
  });

  it('resolved entry is rendered first, prefix matches follow sorted by frequency, deduplicated by headword', async () => {
    const m = await mount();
    type(m.input, 'dhamma');
    // resolved: dhamma (exact). prefix matches: dhammacakka(7), dhammapada(5); dhamma itself deduplicated
    expect(heads(m.results)).toEqual(['dhamma', 'dhammacakka', 'dhammapada']);
    expect(m.results.querySelectorAll('.dict-entry-core')).toHaveLength(3);
  });

  it('resolved hit that is not itself a prefix match (inflected form) is shown first, followed by prefix matches', async () => {
    const m = await mount();
    type(m.input, 'dhammā');
    expect(heads(m.results)).toEqual(['dhamma']);
    // 'dhammapad' resolves (phase 4, longest headword prefix) to 'dhamma', then the prefix match 'dhammapada'
    type(m.input, 'dhammapad');
    expect(heads(m.results)).toEqual(['dhamma', 'dhammapada']);
  });

  it('caps core prefix matches at 60 and simple matches at 40 and sorts simple matches by frequency (missing freq = 0)', async () => {
    const entries: AnyObj[] = [];
    for (let i = 0; i < 70; i++) entries.push({ h: 'zeta' + String(i).padStart(2, '0'), freq: i, pct: 0, senses: [mkSense('z' + i)] });
    const common: AnyObj[] = [];
    for (let i = 0; i < 45; i++) common.push({ h: 'omega' + String(i).padStart(2, '0'), freq: i % 2 === 0 ? i : undefined, en: 'e' + i, pt: 'p', es: 's' });
    const m = await mount({ core: { entries }, common: { entries: common } });
    type(m.input, 'zeta');
    const h1 = heads(m.results);
    // resolved hit: phase 5 -> highest freq prefix (zeta69), then sorted by freq desc, exact excluded by dedupe; capped at 60 prefix matches
    expect(h1).toHaveLength(60);
    expect(h1[0]).toBe('zeta69');
    expect(h1[1]).toBe('zeta68');
    expect(h1[59]).toBe('zeta10');
    type(m.input, 'omega');
    const h2 = heads(m.results);
    expect(h2).toHaveLength(40);
    // resolved: phase 6 first matching common entry in array order that startsWith query -> omega00 (f.startsWith(q) && q.length>=3)
    expect(h2[0]).toBe('omega00');
    // then descending by freq with undefined treated as 0: 44,42,...
    expect(h2.slice(1, 5)).toEqual(['omega44', 'omega42', 'omega40', 'omega38']);
    // all freq-less entries sort after every freq>0 one
    const idxFreqless = h2.indexOf('omega01');
    expect(idxFreqless === -1 || h2.slice(0, idxFreqless).every((x) => Number(x!.slice(5)) % 2 === 0)).toBe(true);
  });

  it('two-letter prefix has no resolved hit (prefix lookup needs 3 chars) but still lists core prefix matches by frequency', async () => {
    const core = {
      entries: [
        { h: 'pubbaka', freq: 5, pct: 0, senses: [mkSense('a')] },
        { h: 'pubbe', freq: 50, pct: 0, senses: [mkSense('b')] },
      ],
    };
    const m = await mount({ core, common: 'fail' });
    type(m.input, 'pu');
    expect(heads(m.results)).toEqual(['pubbe', 'pubbaka']);
  });

  it('exact headword listed after other prefix matches is still ordered first among core matches and deduped against the resolved hit', async () => {
    const core = {
      entries: [
        { h: 'ab1x', freq: 100, pct: 0, senses: [mkSense('x')] },
        { h: 'ab1y', freq: 200, pct: 0, senses: [mkSense('y')] },
        { h: 'ab1', freq: 1, pct: 0, senses: [mkSense('exact')] },
        { h: 'ab1z', freq: 300, pct: 0, senses: [mkSense('z')] },
      ],
    };
    const m = await mount({ core, common: 'fail' });
    type(m.input, 'ab1');
    expect(heads(m.results)).toEqual(['ab1', 'ab1z', 'ab1y', 'ab1x']);
  });

  it('simple entry resolved hit is rendered through the simple renderer and not duplicated among simple matches', async () => {
    const m = await mount();
    type(m.input, 'namo');
    expect(heads(m.results)).toEqual(['Namo']);
    const entry = m.results.querySelector('.dict-entry')!;
    expect(entry.classList.contains('dict-entry-core')).toBe(false);
    expect(entry.querySelector('.headword .pos')!.textContent).toBe('indec');
    expect(entry.querySelector('.meaning')!.textContent).toBe('Homage');
    const fields = Array.from(entry.querySelectorAll('.dict-field')).map((f) => f.textContent);
    expect(fields).toEqual(['Root: nam', 'Synonyms: vandana, pūjā', 'Usage: invocation', 'Occurrences in corpus: 50']);
  });

  it('simple entry optional parts are omitted when absent; meaning follows translation language', async () => {
    const m = await mount({ core: CORE, common: COMMON }, 'en', 'pt');
    type(m.input, 'sabbaññū');
    const entry = m.results.querySelector('.dict-entry')!;
    expect(entry.querySelector('.headword .pos')).toBeNull();
    expect(entry.querySelector('.meaning')!.textContent).toBe('onisciente');
    expect(entry.querySelectorAll('.dict-field')).toHaveLength(0);
    // empty syn array and zero freq are omitted too
    type(m.input, 'namassati');
    expect(m.results.querySelector('.meaning')!.textContent).toBe('presta homenagem');
    expect(m.results.querySelectorAll('.dict-field')).toHaveLength(0);
    type(m.input, 'yathāpi');
    expect(Array.from(m.results.querySelectorAll('.dict-field')).map((f) => f.textContent)).toEqual(['Occurrences in corpus: 3']);
  });

  it('simple entry prefix matches (resolved hit is a different entry) are appended and dedupe by lowercased headword', async () => {
    const common = {
      entries: [
        { h: 'zzaa', freq: 1, en: '1', pt: '1', es: '1' },
        { h: 'ZZAA', freq: 2, en: '2', pt: '2', es: '2' },
        { h: 'zzab', freq: 3, en: '3', pt: '3', es: '3' },
      ],
    };
    const m = await mount({ core: { entries: [] }, common });
    type(m.input, 'zza');
    // resolved: phase 3? no; phase 6 -> first match 'zzaa' (f.startsWith(q) && q.length>=3); matches sorted by freq: zzab(3), ZZAA(2) (dup key skipped), zzaa dup skipped
    expect(heads(m.results)).toEqual(['zzaa', 'zzab']);
  });

  it('core entry rendering: badge, senses with pos/grammar/meaning/root/syn/ant, usage, freq and pct fields', async () => {
    const m = await mount({ core: CORE, common: COMMON }, 'en', 'en');
    type(m.input, 'ceto');
    const entry = m.results.querySelector('.dict-entry')!;
    expect(entry.className).toBe('dict-entry dict-entry-core');
    expect(entry.querySelector('.headword')!.firstChild!.textContent).toBe('Citta / Ceto');
    expect(entry.querySelector('.headword .pos')!.textContent).toBe('90× · 0.90%');
    const senses = entry.querySelectorAll('.dict-sense');
    expect(senses).toHaveLength(2);
    const s1 = senses[0]!;
    expect(s1.querySelector('.dict-sense-id')!.textContent).toBe('citta_1');
    expect(s1.querySelector('.dict-sense-head .pos')!.textContent).toBe('nt.');
    expect(Array.from(s1.querySelectorAll(':scope > .dict-field')).map((f) => f.textContent)).toEqual([
      'Grammar: a-stem',
      'Root: CIT — to think (skt. cit — to perceive)',
      'Synonyms: mano',
      'Antonyms: acitta',
    ]);
    expect(s1.querySelector('.meaning')!.textContent).toBe('mind; heart');
    // sense 2: no pos/grammar, root not in table -> raw root string
    const s2 = senses[1]!;
    expect(s2.querySelector('.dict-sense-head .pos')).toBeNull();
    expect(Array.from(s2.querySelectorAll('.dict-field')).map((f) => f.textContent)).toEqual(['Root: NOPE']);
    const entryFields = Array.from(entry.querySelectorAll(':scope > .dict-field')).map((f) => f.textContent);
    expect(entryFields).toEqual(['Usage: psychology', 'Occurrences in corpus: 90', '% of corpus: 0.90%']);
  });

  it('root rendering variants: sanskrit with translated meaning, sanskrit without translation, root without sanskrit', async () => {
    const m = await mount({ core: CORE, common: COMMON }, 'en', 'pt');
    type(m.input, 'ceto');
    expect(m.results.querySelector('.dict-sense .meaning')!.textContent).toBe('mente; coração');
    // pt has no sanskrit_pt -> "(skt. cit)" only
    expect(m.results.textContent).toContain('Root: CIT — pensar (skt. cit)');
    expect(m.results.textContent).not.toContain('skt. cit —');
    type(m.input, 'dhamma');
    const rootField = Array.from(m.results.querySelectorAll('.dict-field')).map((f) => f.textContent).find((x) => x!.startsWith('Root'));
    expect(rootField).toBe('Root: DHR — sustentar');
  });

  it('core entry without usage/syn has no usage field; labels are localised (PT)', async () => {
    const m = await mount({ core: CORE, common: COMMON }, 'pt', 'pt');
    type(m.input, 'kusala');
    const entry = m.results.querySelector('.dict-entry')!;
    expect(Array.from(entry.querySelectorAll(':scope > .dict-field')).map((f) => f.textContent)).toEqual([
      'Ocorrências no corpus: 80',
      '% do corpus: 0.80%',
    ]);
    expect(entry.querySelector('.dict-sense .meaning')!.textContent).toBe('hábil; salutar');
    expect(Array.from(entry.querySelectorAll('.dict-sense .dict-field')).map((f) => f.textContent)).toEqual(['Gramática: adj.', 'Sinônimos: puñña']);
  });

  it('compound resolved hit renders synthetic summary sense then part senses', async () => {
    const m = await mount();
    type(m.input, 'kusaladhammā');
    const entry = m.results.querySelector('.dict-entry-core')!;
    expect(entry.querySelector('.headword')!.firstChild!.textContent).toBe('kusaladhammā');
    expect(entry.querySelector('.headword .pos')!.textContent).toBe('1× · 0.00%');
    expect(Array.from(entry.querySelectorAll('.dict-sense-id')).map((e) => e.textContent)).toEqual(['kusaladhammā_comp', 'kusala', 'dhamma']);
    expect(entry.querySelector('.dict-sense .meaning')!.textContent).toBe(
      'kusala (wholesome) + dhamma (phenomenon) + kusala (wholesome) + nosense + missing'
    );
  });

  it('languageChanged event re-renders using the new settings', async () => {
    const m = await mount();
    type(m.input, 'kusala');
    expect(m.results.querySelector('.dict-sense .meaning')!.textContent).toBe('wholesome; skilful');
    m.settings.translationLang = 'es';
    m.settings.uiLang = 'es';
    window.dispatchEvent(new Event('languageChanged'));
    expect(m.results.querySelector('.dict-sense .meaning')!.textContent).toBe('hábil; saludable');
    expect(m.results.textContent).toContain('Ocurrencias en el corpus: 80');
  });

  it('paliWordSelected: fills input when different, keeps it when equal or missing, always re-renders', async () => {
    const m = await mount();
    window.dispatchEvent(new CustomEvent('paliWordSelected', { detail: { word: 'kusala' } }));
    expect(m.input.value).toBe('kusala');
    expect(heads(m.results)).toEqual(['kusala']);
    // same word: value unchanged, still rendered
    window.dispatchEvent(new CustomEvent('paliWordSelected', { detail: { word: 'kusala' } }));
    expect(m.input.value).toBe('kusala');
    // detail without word / plain Event: value untouched, rerender with the same query
    window.dispatchEvent(new CustomEvent('paliWordSelected', { detail: {} }));
    window.dispatchEvent(new Event('paliWordSelected'));
    expect(m.input.value).toBe('kusala');
    expect(heads(m.results)).toEqual(['kusala']);
    // empty word is falsy -> not assigned
    window.dispatchEvent(new CustomEvent('paliWordSelected', { detail: { word: '' } }));
    expect(m.input.value).toBe('kusala');
  });

  describe('URL sync (only while the dictionary rail button is active)', () => {
    it('writes ?q= when a query is present, preserving the hash base', async () => {
      const m = await mount();
      const spy = vi.spyOn(history, 'replaceState');
      location.hash = '#/dict?q=old';
      document.querySelectorAll('.rail-btn').forEach((b) => b.classList.toggle('active', (b as HTMLElement).dataset.panel === 'dictionary'));
      type(m.input, 'Kusala');
      expect(spy).toHaveBeenLastCalledWith(null, '', '#/dict?q=kusala');
      expect(location.hash).toBe('#/dict?q=kusala');
      type(m.input, 'dhammā');
      expect(location.hash).toBe('#/dict?q=dhamm%C4%81');
    });

    it('removes ?q= when the query is empty and the hash contains it; leaves hash alone otherwise', async () => {
      const m = await mount();
      document.querySelectorAll('.rail-btn').forEach((b) => b.classList.toggle('active', (b as HTMLElement).dataset.panel === 'dictionary'));
      location.hash = '#/dict?q=abc';
      const spy = vi.spyOn(history, 'replaceState');
      type(m.input, '');
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(null, '', '#/dict');
      expect(location.hash).toBe('#/dict');
      spy.mockClear();
      type(m.input, '');
      expect(spy).not.toHaveBeenCalled();
    });

    it('does nothing when another rail button is active or none is', async () => {
      const m = await mount();
      const spy = vi.spyOn(history, 'replaceState');
      location.hash = '#/x';
      // dom.html default active = tipitaka
      type(m.input, 'kusala');
      expect(spy).not.toHaveBeenCalled();
      document.querySelectorAll('.rail-btn').forEach((b) => b.classList.remove('active'));
      type(m.input, 'kusala');
      expect(spy).not.toHaveBeenCalled();
      expect(location.hash).toBe('#/x');
    });
  });
});

describe('the forms map against words the dictionary lacks', () => {
  it('a map target without an entry is ignored; a negated term without one still shows its parts', async () => {
    const { dict } = await fresh({
      core: { entries: [{ h: 'citta', freq: 1, pct: 1, senses: [mkSense('citta_1')] }], roots: {}, forms: { ghostaṃ: 'ghosta', nazamo: 'na+zama' } },
      common: { entries: [] },
    });
    expect(await dict.lookupPali('ghostaṃ')).toBeNull();
    const negated = (await dict.lookupPali('nazamo')) as AnyObj;
    expect(negated.senses[0].grammar).toBe('na + zama');
  });
});
