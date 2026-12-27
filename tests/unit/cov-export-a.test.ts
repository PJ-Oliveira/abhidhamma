import { describe, it, expect } from 'vitest';
import {
  EPUB_CSS,
  buildEpubCss,
  buildGlossaryHtml,
  buildSectionBodyAndToc,
  buildZip,
  collectUsedTerms,
  crc32,
  escHtml,
  extractHeadingLabel,
  fieldHtml,
  getGroupDisplayTitle,
  getPartDisplayTitle,
  linkifyText,
  segToHtml,
  sliceSegmentsByChapterRange,
  stripInvalidXmlChars,
  toRoman,
  walkNode,
  writeUint16LE,
  writeUint32LE,
  type GlossEntry,
  type LangMode,
} from '../../src/export.js';
import { settings } from '../../src/state.js';
import type { Segment, TocEntry } from '../../src/types.js';
import { dec, enc, unzip } from './cov-export-helpers.js';

// ─────────────────────────────────────────────────────────────────────────────
describe('binary helpers: crc32, writeUint*LE, buildZip', () => {
  it('crc32 matches published CRC-32/ISO-HDLC check values', () => {
    expect(crc32(new Uint8Array())).toBe(0);
    expect(crc32(enc.encode('123456789'))).toBe(0xcbf43926);
    expect(crc32(enc.encode('hello world'))).toBe(0x0d4a1185);
    expect(crc32(new Uint8Array([0]))).toBe(0xd202ef8d);
    expect(crc32(new Uint8Array([0xff, 0xff, 0xff, 0xff]))).toBe(0xffffffff);
  });

  it('writeUint16LE / writeUint32LE write little-endian at the given offset', () => {
    const v = new DataView(new ArrayBuffer(8));
    writeUint16LE(v, 1, 0xabcd);
    writeUint32LE(v, 3, 0x01020304);
    expect(Array.from(new Uint8Array(v.buffer))).toEqual([0, 0xcd, 0xab, 0x04, 0x03, 0x02, 0x01, 0]);
  });

  it('empty archive is just an EOCD record', () => {
    const z = buildZip([]);
    expect(Array.from(z)).toEqual([0x50, 0x4b, 0x05, 0x06, ...new Array(18).fill(0)]);
  });

  it('exact byte layout of a one-entry ASCII archive (stored, flags 0, crc, sizes, offsets)', () => {
    const data = enc.encode('hello');
    const z = buildZip([{ name: 'a.txt', data }], new Date(2026, 11, 26, 13, 45, 31));
    const time = (13 << 11) | (45 << 5) | 15; // two-second steps
    const date = (46 << 9) | (12 << 5) | 26; // years from 1980
    const crc = crc32(data);
    const w16 = (n: number) => [n & 255, (n >>> 8) & 255];
    const w32 = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
    const name = Array.from(enc.encode('a.txt'));
    const local = [...w32(0x04034b50), ...w16(20), ...w16(0), ...w16(0), ...w16(time), ...w16(date), ...w32(crc), ...w32(5), ...w32(5), ...w16(5), ...w16(0), ...name, ...Array.from(data)];
    expect(local).toHaveLength(30 + 5 + 5);
    const central = [
      ...w32(0x02014b50), ...w16(20), ...w16(20), ...w16(0), ...w16(0), ...w16(time), ...w16(date),
      ...w32(crc), ...w32(5), ...w32(5), ...w16(5), ...w16(0), ...w16(0), ...w16(0), ...w16(0), ...w32(0), ...w32(0),
      ...name,
    ];
    expect(central).toHaveLength(46 + 5);
    const eocd = [...w32(0x06054b50), ...w16(0), ...w16(0), ...w16(1), ...w16(1), ...w32(central.length), ...w32(local.length), ...w16(0)];
    expect(Array.from(z)).toEqual([...local, ...central, ...eocd]);
  });

  it('a clock set before 1980 gives the first year ZIP can express, not a negative one', () => {
    const z = buildZip([{ name: 'a', data: enc.encode('x') }], new Date(1975, 0, 2, 0, 0, 0));
    expect([z[12]! | (z[13]! << 8), z[10]! | (z[11]! << 8)]).toEqual([(1 << 5) | 2, 0]);
  });

  it('round-trips multiple entries in order, with correct CRCs and offsets', () => {
    const entries = [
      { name: 'mimetype', data: enc.encode('application/epub+zip') },
      { name: 'OEBPS/content.opf', data: enc.encode('<package/>') },
      { name: 'empty', data: new Uint8Array() },
      { name: 'bin', data: new Uint8Array([0, 1, 2, 255]) },
    ];
    const items = unzip(buildZip(entries));
    expect(items.map((i) => i.name)).toEqual(entries.map((e) => e.name));
    expect(items.map((i) => Array.from(i.data))).toEqual(entries.map((e) => Array.from(e.data)));
    expect(items.map((i) => i.crc)).toEqual(entries.map((e) => crc32(e.data)));
    expect(items[0]!.localOffset).toBe(0);
    expect(items[1]!.localOffset).toBe(30 + 8 + 20);
    expect(items.every((i) => i.flags === 0)).toBe(true);
  });

  it('sets the UTF-8 flag (bit 11) only for names that are not printable ASCII, and stores UTF-8 name bytes', () => {
    const items = unzip(
      buildZip([
        { name: 'plain name.txt', data: enc.encode('x') },
        { name: 'pāḷi.xhtml', data: enc.encode('y') },
        { name: 'tab\tname', data: enc.encode('z') },
        { name: '', data: enc.encode('w') },
        { name: '~', data: enc.encode('t') },
      ])
    );
    expect(items.map((i) => i.flags)).toEqual([0x0000, 0x0800, 0x0800, 0x0000, 0x0000]);
    expect(items.map((i) => i.name)).toEqual(['plain name.txt', 'pāḷi.xhtml', 'tab\tname', '', '~']);
    const z = buildZip([{ name: 'ā', data: new Uint8Array() }]);
    expect(Array.from(z.slice(30, 32))).toEqual([0xc4, 0x81]); // UTF-8 of U+0101
    expect(z[26]).toBe(2); // name length in bytes, not chars
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('escaping & sanitising', () => {
  it('stripInvalidXmlChars removes exactly the XML 1.0-invalid control chars and specials', () => {
    const bad = ['\u0000', '\u0001', '\u0008', '\u000B', '\u000C', '\u000E', '\u001F', '\u007F', '\u0085', '\u009F', '�', '￾', '￿'];
    for (const ch of bad) expect(stripInvalidXmlChars(`a${ch}b`)).toBe('ab');
    for (const ch of ['\t', '\n', '\r', ' ', ' ', '¡', 'ā', '𑀅']) expect(stripInvalidXmlChars(`a${ch}b`)).toBe(`a${ch}b`);
  });

  it('escHtml escapes & < > " in the right order, strips invalid chars, and tolerates null/undefined/numbers', () => {
    expect(escHtml('<a href="x">&amp;</a>')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;amp;&lt;/a&gt;');
    expect(escHtml(null)).toBe('');
    expect(escHtml(undefined)).toBe('');
    expect(escHtml(0)).toBe('0');
    expect(escHtml(42.5)).toBe('42.5');
    expect(escHtml('a\u0000b�c')).toBe('abc');
    expect(escHtml("it's")).toBe("it's");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('collectUsedTerms', () => {
  const G = (h: string, extra: Partial<GlossEntry> = {}): GlossEntry => ({ h, en: h + '-en', pt: h + '-pt', ...extra });
  const seg = (pali?: string): Segment => ({ id: 1, rend: 'bodytext', pali } as Segment);

  it('returns terms whose headword base (first token before " / " or space) is a word of the Pāli text; sorted by headword; each wrapped with entry', () => {
    const glossary = [G('kusala'), G('citta / ceto'), G('ñāṇa vippayutta'), G('dhamma'), G('absent')];
    const out = collectUsedTerms([seg('Citta dhamma ñāṇa kusala')], glossary);
    expect(out.map((e) => e.h)).toEqual(['citta / ceto', 'dhamma', 'kusala', 'ñāṇa vippayutta']);
    expect(out[0]!.entry).toBe(glossary[1]);
    expect(out[0]!.en).toBe('citta / ceto-en');
    // result entries are copies
    expect(out[0]).not.toBe(glossary[1]);
  });

  it('non-commentary mode also matches inflected prefixes (>=3 chars); exact-only for headwords shorter than 3', () => {
    const glossary = [G('kusala'), G('ca'), G('abh')];
    expect(collectUsedTerms([seg('kusalassa cattāro abhidhamma')], glossary).map((e) => e.h)).toEqual(['abh', 'kusala']);
    expect(collectUsedTerms([seg('ca')], glossary).map((e) => e.h)).toEqual(['ca']);
  });

  it('commentary mode requires exact words and drops unsafe translation terms (short ASCII or in the skip list) but keeps diacritic terms', () => {
    const glossary = [G('kusala'), G('mano'), G('citta'), G('kāya'), G('hoti'), G('ñā'), G('dhamma'), G('tena')];
    const text = seg('kusalassa mano citta kāya hoti ñā dhamma tena');
    // exact-only: 'kusalassa' != 'kusala' (but it is a prefix match in the default mode)
    expect(collectUsedTerms([text], glossary, true).map((e) => e.h)).toEqual(['citta', 'dhamma', 'kāya', 'ñā']);
    expect(collectUsedTerms([text], glossary, false).map((e) => e.h)).toEqual(['citta', 'dhamma', 'hoti', 'kāya', 'kusala', 'mano', 'ñā', 'tena']);
  });

  it('commentary safe-term rule: 4+ letters ASCII ok, 3 letters ASCII dropped', () => {
    const glossary = [G('abcd'), G('abc')];
    expect(collectUsedTerms([seg('abcd abc')], glossary, true).map((e) => e.h)).toEqual(['abcd']);
  });

  it('treats missing pali as empty text, normalises NFC and case on both sides, merges words from all segments', () => {
    const decomposed = 'kāya'.normalize('NFD'); // kāya decomposed
    const out = collectUsedTerms([seg(undefined), seg('Kāya'), seg('X'), { id: 2, rend: 'x' } as Segment], [G(decomposed), G('X')]);
    expect(out.map((e) => e.h)).toEqual([decomposed, 'X'].sort((a, b) => a.localeCompare(b, 'pi')));
    expect(collectUsedTerms([seg(undefined)], [G('kusala')])).toEqual([]);
    expect(collectUsedTerms([], [G('kusala')])).toEqual([]);
  });

  it('duplicate headwords (case/NFC-insensitive) are all returned once matched; blank headword base is ignored', () => {
    const glossary = [G('Citta', { en: 'first' }), G('citta', { en: 'second' }), G(' leading'), G(''), G(' / x')];
    const out = collectUsedTerms([seg('citta leading x')], glossary);
    expect(out.map((e) => e.en)).toEqual(['second', 'first']); // sorted: localeCompare puts 'citta' before 'Citta'
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('buildGlossaryHtml', () => {
  const T = (h: string, o: Partial<GlossEntry> = {}): GlossEntry => ({ h, en: `${h} EN`, pt: `${h} PT`, es: `${h} ES`, ...o });

  it('returns an empty string for no terms', () => {
    expect(buildGlossaryHtml([], 'en', new Map())).toBe('');
  });

  it('renders one paragraph per term with headword, optional POS and the definition(s) for the language mode; section title follows document language', () => {
    const terms = [T('citta', { pos: 'nt.' })];
    const cases: Array<[LangMode, string, string]> = [
      ['en', 'Pāḷi Glossary', 'citta EN'],
      ['pali+en', 'Pāḷi Glossary', 'citta EN'],
      ['pt', 'Glossário Pāḷi', 'citta PT'],
      ['pali+pt', 'Glossário Pāḷi', 'citta PT'],
      ['es', 'Glosario Pāḷi', 'citta ES'],
      ['pali+es', 'Glosario Pāḷi', 'citta ES'],
      ['pali+en+pt', 'Glossário Pāḷi', 'citta EN — citta PT'],
      ['pali+en+es', 'Glosario Pāḷi', 'citta EN — citta ES'],
    ];
    for (const [mode, title, defs] of cases) {
      const html = buildGlossaryHtml(terms, mode, new Map());
      expect(html).toBe(
        `\n<section class="glossary-appendix" epub:type="glossary" id="glossary_section">\n<h2 class="chapter glossary-heading" id="glossary_title">${title}</h2>\n<p class="glossary-entry" id="dict_0"><strong>citta</strong> — <em>(nt.)</em> — ${defs}</p>\n</section>`
      );
    }
  });

  it('without POS the em part is omitted; a mode without any language token defaults to English', () => {
    const html = buildGlossaryHtml([T('citta')], 'pali' as LangMode, new Map());
    expect(html).toContain('<p class="glossary-entry" id="dict_0"><strong>citta</strong> — citta EN</p>');
    expect(html).not.toContain('<em>');
  });

  it('falls back to English when the target-language definition is missing, and omits empty definitions', () => {
    const ptMissing = T('x', { pt: '', en: 'only EN' });
    expect(buildGlossaryHtml([ptMissing], 'pt', new Map())).toContain('<strong>x</strong> — only EN</p>');
    const esMissing = T('y', { es: undefined, en: 'only EN' });
    expect(buildGlossaryHtml([esMissing], 'es', new Map())).toContain('<strong>y</strong> — only EN</p>');
    const bothEmptyPt = T('z', { pt: '', en: '' });
    expect(buildGlossaryHtml([bothEmptyPt], 'pt', new Map())).toContain('<p class="glossary-entry" id="dict_0"><strong>z</strong></p>');
    const bothEmptyEs = T('w', { es: '', en: '' });
    expect(buildGlossaryHtml([bothEmptyEs], 'es', new Map())).toContain('<p class="glossary-entry" id="dict_0"><strong>w</strong></p>');
    const trilingualEmptyEn = T('v', { en: '', pt: 'PT only' });
    expect(buildGlossaryHtml([trilingualEmptyEn], 'pali+en+pt', new Map())).toContain('<strong>v</strong> —  — PT only</p>');
  });

  it('escapes headword, pos and definitions', () => {
    const html = buildGlossaryHtml([T('a<b', { pos: '"p"', en: 'x&y' })], 'en', new Map());
    expect(html).toContain('<strong>a&lt;b</strong> — <em>(&quot;p&quot;)</em> — x&amp;y');
  });

  it('assigns ids from the shared termsMap (keyed by NFC-lowercase first word), resolving collisions deterministically', () => {
    const map = new Map<string, string>([['a', '1']]);
    const terms = [T('A'), T('b'), T('b / b2'), T('c')];
    const html = buildGlossaryHtml(terms, 'en', map);
    // idx0 'A' keeps preset id '1'; idx1 'b' wants '1' (used) -> '1_1'; idx2 duplicate headword base 'b' (already mapped to '1_1', used) -> '2'; idx3 -> '3'
    expect(html).toContain('id="dict_1"><strong>A</strong>');
    expect(html).toContain('id="dict_1_1"><strong>b</strong>');
    expect(html).toContain('id="dict_2"><strong>b / b2</strong>');
    expect(html).toContain('id="dict_3"><strong>c</strong>');
    expect(map.get('a')).toBe('1');
    expect(map.get('b')).toBe('2'); // overwritten by the later duplicate
    expect(map.get('c')).toBe('3');
  });

  it('keeps climbing the _N suffix while the candidate ids stay taken', () => {
    // idx0 and idx1 take the preset ids '2' and '2_1'; idx2 has no preset: '2' is used, '2_1' is used, so '2_2'
    const map = new Map<string, string>([['a', '2'], ['b', '2_1']]);
    const html = buildGlossaryHtml([T('a'), T('b'), T('c')], 'en', map);
    expect(html).toContain('id="dict_2"><strong>a</strong>');
    expect(html).toContain('id="dict_2_1"><strong>b</strong>');
    expect(html).toContain('id="dict_2_2"><strong>c</strong>');
    expect(map.get('c')).toBe('2_2');
    // a preset id that is already used by an earlier term is replaced by the positional id
    const map2 = new Map<string, string>([['x', '0'], ['y', '0'], ['z', '0']]);
    const html2 = buildGlossaryHtml([T('x'), T('y'), T('z')], 'en', map2);
    expect(html2).toContain('id="dict_0"><strong>x</strong>');
    expect(html2).toContain('id="dict_1"><strong>y</strong>');
    expect(html2).toContain('id="dict_2"><strong>z</strong>');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('display titles', () => {
  it('group titles per language come from the built-in tables', () => {
    expect(getGroupDisplayTitle('abhidhamma', 'pt')).toBe('Abhidhamma Piṭaka (Textos Canônicos, Comentários e Subcomentários)');
    expect(getGroupDisplayTitle('outros', 'en')).toBe('Abhidhamma Treatises & Compendia');
    expect(getGroupDisplayTitle('visuddhimagga', 'es')).toBe('Visuddhimagga (El Camino de la Purificación y Mahāṭīkā)');
    expect(getGroupDisplayTitle('comentarios', 'en')).toBe('Contemporary Commentaries & Studies');
    expect(getGroupDisplayTitle('comentarios', 'pt')).toBe('Comentários e Estudos Contemporâneos');
    expect(getGroupDisplayTitle('comentarios', 'es')).toBe('Comentarios y Estudios Contemporáneos');
  });

  it('unknown groups fall back to the i18n key; the default language is settings.uiLang', () => {
    expect(getGroupDisplayTitle('dossiers', 'en')).toBe('Thematic Dossiers');
    expect(getGroupDisplayTitle('dossiers', 'pt')).toBe('Dossiês Temáticos');
    expect(getGroupDisplayTitle('nonexistent_group', 'en')).toBe('groupTitle_nonexistent_group');
    settings.uiLang = 'es';
    expect(getGroupDisplayTitle('comentarios')).toBe('Comentarios y Estudios Contemporáneos');
    settings.uiLang = 'en';
    expect(getGroupDisplayTitle('comentarios')).toBe('Contemporary Commentaries & Studies');
    // an unsupported language object key falls through to the English i18n entry
    expect(getGroupDisplayTitle('dossiers', 'fr' as any)).toBe('Thematic Dossiers');
  });

  it('part titles per language; unknown part keys fall back to the i18n key', () => {
    expect(getPartDisplayTitle('mula', 'ignored', 'pt')).toBe('Mūla (Texto Raiz)');
    expect(getPartDisplayTitle('nidanakatha', undefined, 'en')).toBe('Nidānakathā (Commentarial Introduction)');
    expect(getPartDisplayTitle('attha', undefined, 'es')).toBe('Aṭṭhakathā (Comentario)');
    expect(getPartDisplayTitle('tika', undefined, 'pt')).toBe('Ṭīkā (Subcomentário)');
    expect(getPartDisplayTitle('anutika', undefined, 'en')).toBe('Anuṭīkā (Sub-subcommentary)');
    expect(getPartDisplayTitle('texto', undefined, 'en')).toBe('Full Text');
    expect(getPartDisplayTitle('texto', undefined, 'es')).toBe('Texto Completo');
    expect(getPartDisplayTitle('custom', 'Custom Label', 'en')).toBe('part_custom');
    settings.uiLang = 'pt';
    expect(getPartDisplayTitle('mula')).toBe('Mūla (Texto Raiz)');
    settings.uiLang = 'en';
    expect(getPartDisplayTitle('mula')).toBe('Mūla (Root Text)');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('linkifyText', () => {
  const map = new Map<string, string>([['citta', '7'], ['mano', '8'], ['ñā', '9'], ['ca', '10']]);

  it('empty text -> empty; no/empty terms map -> plain escaped text', () => {
    expect(linkifyText('', map)).toBe('');
    expect(linkifyText('a<b', undefined)).toBe('a&lt;b');
    expect(linkifyText('a<b', new Map())).toBe('a&lt;b');
  });

  it('links mapped words (case/NFC-insensitive, original spelling kept), escapes everything else, honours the link prefix', () => {
    expect(linkifyText('Citta & <mano>.', map)).toBe(
      '<a epub:type="glossref" href="glossary.xhtml#dict_7">Citta</a> &amp; &lt;<a epub:type="glossref" href="glossary.xhtml#dict_8">mano</a>&gt;.'
    );
    expect(linkifyText('citta', map, '')).toBe('<a epub:type="glossref" href="#dict_7">citta</a>');
    expect(linkifyText('citta', map, 'g.xhtml')).toBe('<a epub:type="glossref" href="g.xhtml#dict_7">citta</a>');
    const nfd = 'ñā'; // ñā decomposed
    expect(linkifyText(nfd, map, '', false)).toBe(`<a epub:type="glossref" href="#dict_9">${nfd}</a>`);
    expect(linkifyText('unknown citta', map, '')).toBe('unknown <a epub:type="glossref" href="#dict_7">citta</a>');
  });

  it('translation mode skips unsafe terms (skip-list / short ASCII) but links diacritic short terms', () => {
    expect(linkifyText('mano ca ñā citta', map, '', true)).toBe(
      'mano ca <a epub:type="glossref" href="#dict_9">ñā</a> <a epub:type="glossref" href="#dict_7">citta</a>'
    );
    expect(linkifyText('mano ca', map, '', false)).toBe(
      '<a epub:type="glossref" href="#dict_8">mano</a> <a epub:type="glossref" href="#dict_10">ca</a>'
    );
  });

  it('word characters include combining marks; digits and punctuation are separators', () => {
    expect(linkifyText('1citta2', map, '')).toBe('1<a epub:type="glossref" href="#dict_7">citta</a>2');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('walkNode', () => {
  const html = (s: string) => {
    const d = document.createElement('div');
    d.innerHTML = s;
    return d;
  };
  const map = new Map<string, string>([['citta', '0']]);

  it('maps inline markup to XHTML: b/strong, i/em, sup (empty dropped), br, p with/without rend, unknown tags unwrapped', () => {
    expect(walkNode(html('<b>x</b><strong>y</strong>'))).toBe('<strong>x</strong><strong>y</strong>');
    expect(walkNode(html('<i>x</i><em>y</em>'))).toBe('<em>x</em><em>y</em>');
    expect(walkNode(html('a<sup>1</sup>b<sup></sup>c'))).toBe('a<sup>1</sup>bc');
    expect(walkNode(html('a<br>b'))).toBe('a<br/>b');
    expect(walkNode(html('<p rend="gatha">verse</p>'))).toBe('<br/><span class="rend-gatha">verse</span>');
    expect(walkNode(html('<p>plain</p>'))).toBe('<br/><span>plain</span>');
    expect(walkNode(html('<p rend="x"></p>after'))).toBe('after');
    expect(walkNode(html('<span>in<em>ner</em></span>'))).toBe('in<em>ner</em>');
    expect(walkNode(html('<p rend="a&quot;b">t</p>'))).toBe('<br/><span class="rend-a&quot;b">t</span>');
  });

  it('drops var-note elements and non-element/text nodes (comments)', () => {
    expect(walkNode(html('x<sup class="var-note">skip</sup>y<!--c-->z'))).toBe('xyz');
    expect(walkNode(document.createComment('hi'))).toBe('');
  });

  it('text nodes are linkified with the supplied map/prefix/translation flag; a text node without textContent yields empty', () => {
    expect(walkNode(html('citta here'), map, 'g.xhtml')).toBe('<a epub:type="glossref" href="g.xhtml#dict_0">citta</a> here');
    expect(walkNode(document.createTextNode('citta'), map, '', false)).toBe('<a epub:type="glossref" href="#dict_0">citta</a>');
    expect(walkNode({ nodeType: 3, textContent: null } as unknown as Node, map)).toBe('');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('fieldHtml (stack-balanced inline sanitiser)', () => {
  const map = new Map<string, string>([['citta', '0']]);
  it('empty input -> empty; text without tags is linkified/escaped', () => {
    expect(fieldHtml('')).toBe('');
    expect(fieldHtml('a < b & c')).toBe('a &lt; b &amp; c');
    expect(fieldHtml('citta', map, '')).toBe('<a epub:type="glossref" href="#dict_0">citta</a>');
  });

  it('removes var-note superscripts (any attribute quoting) and self-closing <p rend/>', () => {
    expect(fieldHtml('a<sup class="var-note">x</sup>b')).toBe('ab');
    expect(fieldHtml("a<sup class='var-note' id=1>x</sup>b")).toBe('ab');
    expect(fieldHtml('a<sup class=var-note>x</sup>b')).toBe('ab');
    expect(fieldHtml('a<p rend="gatha"/>b')).toBe('ab');
    expect(fieldHtml("a<p rend='x' />b")).toBe('ab');
    expect(fieldHtml('<sup>1</sup>')).toBe('<sup>1</sup>');
  });

  it('maps b/strong/i/em/sup/br/p, ignoring attributes and tag case', () => {
    expect(fieldHtml('<b class="x">a</b><STRONG>b</STRONG>')).toBe('<strong>a</strong><strong>b</strong>');
    expect(fieldHtml('<i id="q">a</i><EM>b</EM>')).toBe('<em>a</em><em>b</em>');
    expect(fieldHtml('<sup id="n">1</sup>')).toBe('<sup>1</sup>');
    expect(fieldHtml('a<br>b<br/>c<BR />d')).toBe('a<br/>b<br/>c<br/>d');
    expect(fieldHtml('<p rend="indent">x</p>')).toBe('<br/><span class="rend-indent">x</span>');
    expect(fieldHtml("<p rend='a&b'>x</p>")).toBe('<br/><span class="rend-a&amp;b">x</span>');
    expect(fieldHtml('<p>x</p>')).toBe('<br/><span>x</span>');
    expect(fieldHtml('<p class="z">x</p>')).toBe('<br/><span>x</span>');
  });

  it('drops unknown tags (keeping their text), ignores stray closing tags, and closes anything left open', () => {
    expect(fieldHtml('<div>a</div><span>b</span><a href="x">c</a>')).toBe('abc');
    expect(fieldHtml('a</b>b</i>c</sup>d</p>e')).toBe('abcde');
    expect(fieldHtml('<b>open')).toBe('<strong>open</strong>');
    expect(fieldHtml('<b><i>open')).toBe('<strong><em>open</em></strong>');
    expect(fieldHtml('<sup>1<p>x')).toBe('<sup>1<br/><span>x</span></sup>');
  });

  it('closing a tag closes every inner tag opened after it (well-formed output)', () => {
    expect(fieldHtml('<b>x<i>y</b>z</i>w')).toBe('<strong>x<em>y</em></strong>zw');
    expect(fieldHtml('<i><b>x</i>y')).toBe('<em><strong>x</strong></em>y');
    expect(fieldHtml('<p>a<b>b</p>c')).toBe('<br/><span>a<strong>b</strong></span>c');
  });

  it('only the nearest matching open tag is closed', () => {
    expect(fieldHtml('<b>a<b>b</b>c</b>d')).toBe('<strong>a<strong>b</strong>c</strong>d');
  });

  it('text between tags is linkified with prefix and translation flag', () => {
    expect(fieldHtml('<b>citta</b> mano', new Map([['citta', '0'], ['mano', '1']]), 'g.xhtml', true)).toBe(
      '<strong><a epub:type="glossref" href="g.xhtml#dict_0">citta</a></strong> mano'
    );
  });

  it('strips invalid XML characters before processing', () => {
    expect(fieldHtml('a\u0001<b>b\u0000</b>')).toBe('a<strong>b</strong>');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('segToHtml', () => {
  const base = (over: Partial<Segment>): Segment =>
    ({ id: 5, rend: 'bodytext', pali: 'Kusalā dhammā', en: 'Wholesome states', pt: 'Estados benéficos', es: 'Estados hábiles', ...over }) as Segment;
  const line = (cls: string, lang: string, inner: string, tag = 'span') => `<${tag} class="line ${cls}" lang="${lang}">${inner}</${tag}>`;
  const badge = (n: string) => `<span class="paranum-badge">${n}.</span> `;

  it('the Spanish modes print the Spanish notes, the others the Portuguese ones', () => {
    const seg = base({ es: 'Estados saludables', notes: ['Nota em português'], notes_es: ['Nota en español'] });
    expect(segToHtml(seg, 'es')).toContain('Nota en español');
    expect(segToHtml(seg, 'es')).not.toContain('Nota em português');
    expect(segToHtml(seg, 'pt')).toContain('Nota em português');
  });

  it('the English modes print the English notes when the book has them', () => {
    const seg = base({ notes: ['Nota em português'], notes_en: ['English note'] });
    expect(segToHtml(seg, 'en')).toContain('English note');
    expect(segToHtml(seg, 'pali')).toContain('English note');
    expect(segToHtml(seg, 'pt')).toContain('Nota em português');
    expect(segToHtml(base({ notes: ['Nota em português'] }), 'en')).toContain('Nota em português');
  });

  it('the Spanish line shows the paragraph number only when it is the first line', () => {
    const seg = base({ paranum: '5', es: 'Estados saludables' });
    const numbered = (mode: Parameters<typeof segToHtml>[1]) => segToHtml(seg, mode).split('lang="es"')[1]!.includes('5');
    expect(numbered('es')).toBe(true);
    expect(numbered('pali+es')).toBe(false);
  });

  it('body text, pali+en+pt: three lines, paranum badge only on the first visible line, wrapped in <p class="seg bodytext">', () => {
    expect(segToHtml(base({ paranum: '5' }), 'pali+en+pt')).toBe(
      `<p class="seg bodytext"><span class="seg-inner">${line('pali', 'pi', badge('5') + 'Kusalā dhammā')}${line('en', 'en', 'Wholesome states')}${line('pt', 'pt', 'Estados benéficos')}</span></p>`
    );
  });

  it('the paranum badge moves to the first language that is shown', () => {
    const seg = base({ paranum: 7 as any });
    expect(segToHtml(seg, 'en')).toContain(line('en', 'en', badge('7') + 'Wholesome states'));
    expect(segToHtml(seg, 'pt')).toBe(`<p class="seg bodytext"><span class="seg-inner">${line('pt', 'pt', badge('7') + 'Estados benéficos')}</span></p>`);
    expect(segToHtml(seg, 'es')).toBe(`<p class="seg bodytext"><span class="seg-inner">${line('es', 'es', badge('7') + 'Estados hábiles')}</span></p>`);
    expect(segToHtml(seg, 'pali+pt')).toBe(`<p class="seg bodytext"><span class="seg-inner">${line('pali', 'pi', badge('7') + 'Kusalā dhammā')}${line('pt', 'pt', 'Estados benéficos')}</span></p>`);
    expect(segToHtml(seg, 'pali+es')).toBe(`<p class="seg bodytext"><span class="seg-inner">${line('pali', 'pi', badge('7') + 'Kusalā dhammā')}${line('es', 'es', 'Estados hábiles')}</span></p>`);
    expect(segToHtml(seg, 'pali+en+es')).toBe(
      `<p class="seg bodytext"><span class="seg-inner">${line('pali', 'pi', badge('7') + 'Kusalā dhammā')}${line('en', 'en', 'Wholesome states')}${line('es', 'es', 'Estados hábiles')}</span></p>`
    );
    expect(segToHtml(seg, 'pali+en')).toBe(
      `<p class="seg bodytext"><span class="seg-inner">${line('pali', 'pi', badge('7') + 'Kusalā dhammā')}${line('en', 'en', 'Wholesome states')}</span></p>`
    );
    // en shown without pali: badge on en, none on pt
    expect(segToHtml(seg, 'en')).not.toContain(line('pt', 'pt', 'x'));
  });

  it('paranum "" or null shows no badge; numeric 0 does', () => {
    expect(segToHtml(base({ paranum: '' }), 'pt')).not.toContain('paranum-badge');
    expect(segToHtml(base({ paranum: null as any }), 'pt')).not.toContain('paranum-badge');
    expect(segToHtml(base({ paranum: undefined }), 'pt')).not.toContain('paranum-badge');
    expect(segToHtml(base({ paranum: 0 as any }), 'pt')).toContain(badge('0'));
  });

  it('modes only emit the languages they ask for, and skip empty translations', () => {
    const only = base({ pt: '', es: undefined as any });
    expect(segToHtml(only, 'pali+en+pt')).not.toContain('class="line pt"');
    expect(segToHtml(only, 'es')).toBe('');
    expect(segToHtml(only, 'pt')).toBe('');
    expect(segToHtml(base({}), 'en')).not.toContain('class="line pali"');
    expect(segToHtml(base({}), 'en')).not.toContain('class="line pt"');
  });

  it('English falls back to the Pāli text when no English exists; identical Pāli/English is shown once when Pāli is visible', () => {
    const noEn = base({ en: undefined as any, pali: 'Chapter heading' });
    expect(segToHtml(noEn, 'en')).toContain(line('en', 'en', 'Chapter heading'));
    const same = base({ en: 'Same', pali: 'Same' });
    const out = segToHtml(same, 'pali+en');
    expect(out).toContain(line('pali', 'en', 'Same')); // paliText === enText => English-base text: lang="en"
    expect(out.match(/class="line /g)).toHaveLength(1);
    // pali not visible: English line is kept
    expect(segToHtml(same, 'en')).toContain(line('en', 'en', 'Same'));
  });

  it('the Pāli field is marked as English in modern books or when it equals the English text; its words are not used to guess', () => {
    expect(segToHtml(base({}), 'pali+pt', undefined, 'glossary.xhtml', undefined, '', true)).toContain(line('pali', 'en', 'Kusalā dhammā'));
    expect(segToHtml(base({}), 'pali+pt')).toContain(line('pali', 'pi', 'Kusalā dhammā'));
    expect(segToHtml(base({ pali: 'The Preface', en: '' }), 'pali+pt', undefined, 'glossary.xhtml', undefined, '', true)).toContain(line('pali', 'en', 'The Preface'));
    // "a" and "so" are Pāli words too
    expect(segToHtml(base({ pali: 'So vata a', en: '' }), 'pali+pt')).toContain(line('pali', 'pi', 'So vata a'));
    expect(segToHtml(base({ pali: 'Nidānakathā', en: '' }), 'pali+pt')).toContain(line('pali', 'pi', 'Nidānakathā'));
    // en present and different => not English base
    expect(segToHtml(base({ pali: 'The Preface', en: 'Prefácio' }), 'pali+pt')).toContain(line('pali', 'pi', 'The Preface'));
    // no Pāli text => no English-base flag, no pali line
    expect(segToHtml(base({ pali: '', en: '' }), 'pali+pt')).toContain('class="line pt"');
  });

  it('a glossary-linked Pāli line is forced visible in translation-only modes when few terms (<=3) match the Pāli text', () => {
    const map = new Map([['kusalā', '4']]);
    const out = segToHtml(base({}), 'pt', map, '', undefined, '', false);
    expect(out).toBe(
      `<p class="seg bodytext"><span class="seg-inner">${line('pali', 'pi', '<a epub:type="glossref" href="#dict_4">Kusalā</a> dhammā')}${line('pt', 'pt', 'Estados benéficos')}</span></p>`
    );
    // 4+ entries in the map disable the forcing
    const big = new Map([['kusalā', '4'], ['a', '1'], ['b', '2'], ['c', '3']]);
    expect(segToHtml(base({}), 'pt', big, '', undefined, '', false)).not.toContain('class="line pali"');
    // no match in the text => not forced
    expect(segToHtml(base({}), 'pt', new Map([['zzz', '1']]))).not.toContain('class="line pali"');
    // numeric-only Pāli text has no words => not forced
    expect(segToHtml(base({ pali: '123' }), 'pt', map)).not.toContain('class="line pali"');
    // never forced for English-base (commentary) segments
    expect(segToHtml(base({ pali: 'citta x' }), 'pt', new Map([['citta', '1']]), '', undefined, '', true)).not.toContain('class="line pali"');
    // already visible with pali modes: pali links are NOT added (only forced links are)
    expect(segToHtml(base({}), 'pali+pt', map)).toContain(line('pali', 'pi', 'Kusalā dhammā'));
  });

  it('translations are linked with the (translation-restricted) glossary', () => {
    const map = new Map([['citta', '1'], ['mano', '2']]);
    const out = segToHtml(base({ pt: 'citta e mano', en: 'citta mano' }), 'pali+en+pt', map, 'g.xhtml');
    expect(out).toContain(line('en', 'en', '<a epub:type="glossref" href="g.xhtml#dict_1">citta</a> mano'));
    expect(out).toContain(line('pt', 'pt', '<a epub:type="glossref" href="g.xhtml#dict_1">citta</a> e mano'));
  });

  it('block wrappers and line containers per rend (headings use spans, structural blocks use divs)', () => {
    const mk = (rend: string) => segToHtml(base({ rend, pali: 'P', en: 'E' }), 'pali+en', undefined, '', 'anc');
    const spans = (rend: string) => `${line('pali', 'pi', 'P')}${line('en', 'en', 'E')}`;
    const divs = (rend: string) => `${line('pali', 'pi', 'P', 'div')}${line('en', 'en', 'E', 'div')}`;
    expect(mk('book')).toBe(`<h1 class="seg title" id="anc">${spans('book')}</h1>`);
    expect(mk('title')).toBe(`<h1 class="seg title" id="anc">${spans('title')}</h1>`);
    expect(mk('nikaya')).toBe(`<h1 class="seg title" id="anc">${spans('nikaya')}</h1>`);
    expect(mk('chapter')).toBe(`<h2 class="seg chapter" id="anc">${spans('chapter')}</h2>`);
    expect(mk('subhead')).toBe(`<h3 class="seg subhead" id="anc">${spans('subhead')}</h3>`);
    expect(mk('subsubhead')).toBe(`<h4 class="seg subsubhead" id="anc">${spans('subsubhead')}</h4>`);
    expect(mk('hangnum')).toBe(`<div class="seg hangnum" id="anc">${divs('hangnum')}</div>`);
    expect(mk('indent')).toBe(`<blockquote class="seg indent" id="anc">${divs('indent')}</blockquote>`);
    expect(mk('footnote')).toBe(`<div class="seg footnote" id="anc">${divs('footnote')}</div>`);
    expect(mk('centre')).toBe(`<div class="seg centre" id="anc">${divs('centre')}</div>`);
    expect(mk('glossary')).toBe(`<div class="seg glossary" id="anc">${divs('glossary')}</div>`);
    expect(mk('gatha1')).toBe(`<div class="seg gatha gatha1" id="anc">${divs('gatha1')}</div>`);
    expect(mk('gatha3last')).toBe(`<div class="seg gatha gatha3last" id="anc">${divs('gatha3last')}</div>`);
    expect(mk('bodytext')).toBe(`<p class="seg bodytext" id="anc"><span class="seg-inner">${spans('bodytext')}</span></p>`);
    expect(mk('unknownrend')).toBe(`<p class="seg bodytext" id="anc"><span class="seg-inner">${spans('x')}</span></p>`);
    expect(segToHtml({ id: 1, pali: 'P' } as Segment, 'pali+en')).toBe(`<p class="seg bodytext"><span class="seg-inner">${line('pali', 'pi', 'P')}</span></p>`);
  });

  it('anchor ids are HTML-escaped and omitted when not provided', () => {
    expect(segToHtml(base({ rend: 'chapter' }), 'en', undefined, '', 'a"b<c')).toContain('<h2 class="seg chapter" id="a&quot;b&lt;c">');
    expect(segToHtml(base({ rend: 'chapter' }), 'en')).toContain('<h2 class="seg chapter">');
    expect(segToHtml(base({ rend: 'chapter' }), 'en', undefined, '', '')).toContain('<h2 class="seg chapter">');
  });

  it('footnotes: numbered noderefs appended to the content and escaped aside elements appended after the block; ids use the note prefix when given', () => {
    const seg = base({ id: 'x.1/y' as any, notes: ['first <note>', 'second'] });
    const withPrefix = segToHtml(seg, 'pt', undefined, '', undefined, 'part_s3');
    expect(withPrefix).toBe(
      `<p class="seg bodytext"><span class="seg-inner">${line('pt', 'pt', 'Estados benéficos')}` +
        ` <a epub:type="noteref" class="footnote-ref" href="#part_s3_note_x_1_y_0"><sup>[1]</sup></a>` +
        ` <a epub:type="noteref" class="footnote-ref" href="#part_s3_note_x_1_y_1"><sup>[2]</sup></a></span></p>` +
        `\n<aside epub:type="footnote" id="part_s3_note_x_1_y_0" class="epub-footnote"><p>first &lt;note&gt;</p></aside>` +
        `\n<aside epub:type="footnote" id="part_s3_note_x_1_y_1" class="epub-footnote"><p>second</p></aside>`
    );
    const noPrefix = segToHtml(base({ id: 9, notes: ['n'] }), 'pt');
    expect(noPrefix).toContain('href="#note_9_0"');
    expect(noPrefix).toContain('<aside epub:type="footnote" id="note_9_0" class="epub-footnote"><p>n</p></aside>');
    expect(segToHtml(base({ notes: [] }), 'pt')).not.toContain('aside');
  });

  it('a segment with nothing to show produces an empty string, but a note alone is enough to produce output', () => {
    expect(segToHtml({ id: 1, rend: 'bodytext' } as Segment, 'pt')).toBe('');
    expect(segToHtml({ id: 1, rend: 'bodytext', notes: ['only'] } as Segment, 'pt')).toContain('<aside');
  });

  it('numeric fields are stringified; stray invalid XML chars are dropped', () => {
    expect(segToHtml({ id: 1, rend: 'bodytext', pali: 'x', en: 12 as any }, 'en')).toContain(line('en', 'en', '12'));
    expect(segToHtml(base({ pt: 'a\u0000b' }), 'pt')).toContain(line('pt', 'pt', 'ab'));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('extractHeadingLabel', () => {
  const S = (o: Partial<Segment>) => ({ id: 1, rend: 'chapter', ...o }) as Segment;
  const full = S({ pali: 'Pāli', pt: 'Português', en: 'English', es: 'Español' });

  it('Pāli primary with the first available translation as secondary (pt > en > es), per mode', () => {
    expect(extractHeadingLabel(full, 'pali+pt')).toBe('Pāli — Português');
    expect(extractHeadingLabel(full, 'pali+en')).toBe('Pāli — English');
    expect(extractHeadingLabel(full, 'pali+es')).toBe('Pāli — Español');
    expect(extractHeadingLabel(full, 'pali+en+pt')).toBe('Pāli — Português');
    expect(extractHeadingLabel(full, 'pali+en+es')).toBe('Pāli — English');
  });

  it('secondary is skipped when equal (case-insensitive) to the Pāli label; next language is tried', () => {
    expect(extractHeadingLabel(S({ pali: 'Same', pt: 'SAME', en: 'English' }), 'pali+en+pt')).toBe('Same — English');
    expect(extractHeadingLabel(S({ pali: 'Same', pt: 'same', en: 'same', es: 'Otro' }), 'pali+en+pt')).toBe('Same');
    expect(extractHeadingLabel(S({ pali: 'Same', en: 'same', es: 'Otro' }), 'pali+en+es')).toBe('Same — Otro');
    expect(extractHeadingLabel(S({ pali: 'Same', es: 'same' }), 'pali+en+es')).toBe('Same');
    expect(extractHeadingLabel(S({ pali: 'Same', pt: 'same' }), 'pali+pt')).toBe('Same');
    expect(extractHeadingLabel(S({ pali: 'Same', pt: '', en: 'E' }), 'pali+en+pt')).toBe('Same — E');
  });

  it('translation-only modes use that language, falling back through en, es and finally any available field', () => {
    expect(extractHeadingLabel(full, 'pt')).toBe('Português');
    expect(extractHeadingLabel(full, 'en')).toBe('English');
    expect(extractHeadingLabel(full, 'es')).toBe('Español');
    // pali mode but pali empty: first translation per mode
    expect(extractHeadingLabel(S({ pt: 'P', en: 'E' }), 'pali+pt')).toBe('P');
    expect(extractHeadingLabel(S({ en: 'E', es: 'S' }), 'pali+en')).toBe('E');
    expect(extractHeadingLabel(S({ es: 'S' }), 'pali+es')).toBe('S');
    // mode language missing -> final fallback chain pali || pt || en || es
    expect(extractHeadingLabel(S({ pali: 'Pl', en: 'E' }), 'pt')).toBe('Pl');
    expect(extractHeadingLabel(S({ pt: 'P', en: 'E' }), 'es')).toBe('P');
    expect(extractHeadingLabel(S({ en: 'E', es: 'S' }), 'pt')).toBe('E');
    expect(extractHeadingLabel(S({ es: 'S' }), 'en')).toBe('S');
    expect(extractHeadingLabel(S({}), 'pali+pt')).toBe('');
    // mixed trilingual: pali empty, pt empty -> en
    expect(extractHeadingLabel(S({ en: 'E', es: 'S' }), 'pali+en+pt')).toBe('E');
    expect(extractHeadingLabel(S({ es: 'S' }), 'pali+en+es')).toBe('S');
  });

  it('strips markup and var-note footnotes, collapses whitespace', () => {
    expect(extractHeadingLabel(S({ pali: '<b>Foo</b>bar  <i>baz</i>\n qux' }), 'pali+pt')).toBe('Foo bar baz qux');
    expect(extractHeadingLabel(S({ pali: 'A<sup class="var-note">note</sup>B' }), 'pali+pt')).toBe('AB');
    expect(extractHeadingLabel(S({ pali: '   ' , pt: 'ok'}), 'pali+pt')).toBe('ok');
  });

  it('truncates labels longer than 120 characters to 117 + ellipsis (counting the secondary part), leaves 120 intact', () => {
    expect(extractHeadingLabel(S({ pali: 'A'.repeat(120) }), 'pali+pt')).toBe('A'.repeat(120));
    expect(extractHeadingLabel(S({ pali: 'A'.repeat(121) }), 'pali+pt')).toBe('A'.repeat(117) + '…');
    const combined = extractHeadingLabel(S({ pali: 'A'.repeat(100), pt: 'B'.repeat(100) }), 'pali+pt');
    expect(combined).toBe('A'.repeat(100) + ' — ' + 'B'.repeat(14) + '…');
    expect(combined).toHaveLength(118);
  });
});

describe('toRoman', () => {
  it('formats 1..3999 as roman numerals', () => {
    const table: Array<[number, string]> = [[1, 'I'], [2, 'II'], [3, 'III'], [4, 'IV'], [5, 'V'], [9, 'IX'], [14, 'XIV'], [40, 'XL'], [49, 'XLIX'], [90, 'XC'], [400, 'CD'], [900, 'CM'], [1994, 'MCMXCIV'], [2024, 'MMXXIV'], [3999, 'MMMCMXCIX']];
    for (const [n, r] of table) expect(toRoman(n)).toBe(r);
  });
  it('returns the decimal string outside the supported domain', () => {
    for (const n of [0, -3, 4000, 1.5, NaN, Infinity]) expect(toRoman(n)).toBe(String(n));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('buildSectionBodyAndToc', () => {
  const S = (id: number, rend: string, pali: string, pt = '', extra: Partial<Segment> = {}) => ({ id, rend, pali, pt, ...extra }) as Segment;
  const map = new Map<string, string>();

  it('numbers chapters and subchapters, attaches anchors to headings, and joins rendered blocks with newlines', () => {
    const segs = [
      S(1, 'chapter', 'Ch A', 'Cap A'),
      S(2, 'subhead', 'Sub 1', 'Sub 1 pt'),
      S(3, 'subsubhead', 'SubSub', 'SubSub pt'),
      S(4, 'bodytext', 'Body', 'Corpo'),
      S(5, 'chapter', 'Ch B', 'Cap B'),
      S(6, 'subhead', 'Sub 2', 'Sub 2 pt'),
    ];
    const r = buildSectionBodyAndToc(segs, 'pali+pt', map, 'p', 'g.xhtml');
    expect(r.chapters).toEqual([
      { id: 'p_ch1', label: 'Ch A — Cap A', rend: 'chapter', subchapters: [{ id: 'p_sub1', label: 'Sub 1 — Sub 1 pt', level: 'subhead' }, { id: 'p_sub2', label: 'SubSub — SubSub pt', level: 'subsubhead' }] },
      { id: 'p_ch2', label: 'Ch B — Cap B', rend: 'chapter', subchapters: [{ id: 'p_sub3', label: 'Sub 2 — Sub 2 pt', level: 'subhead' }] },
    ]);
    const blocks = r.bodyHtml.split('\n');
    expect(blocks).toHaveLength(6);
    expect(blocks[0]).toContain('<h2 class="seg chapter" id="p_ch1">');
    expect(blocks[1]).toContain('<h3 class="seg subhead" id="p_sub1">');
    expect(blocks[2]).toContain('<h4 class="seg subsubhead" id="p_sub2">');
    expect(blocks[3]).toBe('<p class="seg bodytext"><span class="seg-inner"><span class="line pali" lang="pi">Body</span><span class="line pt" lang="pt">Corpo</span></span></p>');
    expect(blocks[4]).toContain('id="p_ch2"');
    expect(blocks[5]).toContain('id="p_sub3"');
  });

  it('book / title / nikaya / chapter all open chapters and record their rend', () => {
    const r = buildSectionBodyAndToc([S(1, 'book', 'B'), S(2, 'nikaya', 'N'), S(3, 'title', 'T'), S(4, 'chapter', 'C')], 'pali+pt', map, 'x', '');
    expect(r.chapters.map((c) => [c.id, c.rend, c.label])).toEqual([
      ['x_ch1', 'book', 'B'],
      ['x_ch2', 'nikaya', 'N'],
      ['x_ch3', 'title', 'T'],
      ['x_ch4', 'chapter', 'C'],
    ]);
  });

  it('consecutive duplicate running "title" headers are not added to the TOC (but still rendered); only titles are de-duplicated and only against the previous chapter', () => {
    const segs = [S(1, 'title', 'Run'), S(2, 'title', 'RUN'), S(3, 'title', 'run'), S(4, 'chapter', 'Run'), S(5, 'title', 'Run')];
    const r = buildSectionBodyAndToc(segs, 'pali+pt', map, 'p', '');
    // 1 added; 2,3 skipped (dup of last raw label); 4 chapter with same label is NOT skipped (-> II); 5 title dup of last raw label "Run" skipped
    expect(r.chapters.map((c) => c.label)).toEqual(['Run', 'Run (II)']);
    expect(r.chapters.map((c) => c.id)).toEqual(['p_ch1', 'p_ch2']);
    expect(r.bodyHtml.split('\n')).toHaveLength(5); // all segments rendered
    expect(r.bodyHtml.split('\n')[1]).not.toContain(' id="');
    expect(r.bodyHtml.split('\n')[2]).not.toContain(' id="');
    expect(r.bodyHtml.split('\n')[4]).not.toContain(' id="');
  });

  it('a first title is never a duplicate; a different title after a duplicate is added', () => {
    const r = buildSectionBodyAndToc([S(1, 'title', 'A'), S(2, 'title', 'B'), S(3, 'title', 'B'), S(4, 'title', 'A')], 'pali+pt', map, 'p', '');
    expect(r.chapters.map((c) => c.label)).toEqual(['A', 'B', 'A (II)']);
  });

  it('recurring chapter labels are qualified with roman occurrence numbers (case-insensitive)', () => {
    const r = buildSectionBodyAndToc([S(1, 'chapter', 'Same'), S(2, 'chapter', 'same'), S(3, 'chapter', 'SAME'), S(4, 'chapter', 'Other'), S(5, 'chapter', 'Same')], 'pali+pt', map, 'p', '');
    expect(r.chapters.map((c) => c.label)).toEqual(['Same', 'same (II)', 'SAME (III)', 'Other', 'Same (IV)']);
  });

  it('chapters whose label is empty are not listed and get no anchor; their body is still emitted when it has content', () => {
    const segs = [S(1, 'chapter', '', ''), S(2, 'chapter', '', '')];
    const r = buildSectionBodyAndToc(segs, 'pali+pt', map, 'p', '');
    expect(r.chapters).toEqual([]);
    expect(r.bodyHtml).toBe(''); // pali+pt: nothing renderable in either segment
    const r2 = buildSectionBodyAndToc([S(1, 'chapter', '', '', { notes: ['n'] })], 'pali+pt', map, 'p', '');
    expect(r2.chapters).toEqual([]);
    expect(r2.bodyHtml).toContain('<h2 class="seg chapter">');
    expect(r2.bodyHtml).toContain('id="p_s0_note_1_0"');
  });

  it('a subheading before any chapter creates an implicit opening chapter that holds later subheads', () => {
    const r = buildSectionBodyAndToc([S(1, 'subhead', 'Opening'), S(2, 'subhead', 'Next'), S(3, 'chapter', 'Opening'), S(4, 'subsubhead', 'Deep')], 'pali+pt', map, 'p', '');
    expect(r.chapters).toEqual([
      { id: 'p_ch1', label: 'Opening', rend: 'chapter', subchapters: [{ id: 'p_sub1', label: 'Next', level: 'subhead' }] },
      { id: 'p_ch2', label: 'Opening (II)', rend: 'chapter', subchapters: [{ id: 'p_sub2', label: 'Deep', level: 'subsubhead' }] },
    ]);
    expect(r.bodyHtml.split('\n')[0]).toContain('<h3 class="seg subhead" id="p_ch1">');
  });

  it('the implicit chapter participates in running-title de-duplication and label counting', () => {
    const r = buildSectionBodyAndToc([S(1, 'subhead', 'Intro'), S(2, 'title', 'intro'), S(3, 'chapter', 'Intro')], 'pali+pt', map, 'p', '');
    expect(r.chapters.map((c) => c.label)).toEqual(['Intro', 'Intro (II)']);
  });

  it('subheads with an empty label get no anchor and are not listed', () => {
    const r = buildSectionBodyAndToc([S(1, 'chapter', 'C'), S(2, 'subhead', '', '', { notes: ['x'] }), S(3, 'subhead', 'Real')], 'pali+pt', map, 'p', '');
    expect(r.chapters[0]!.subchapters.map((s) => s.label)).toEqual(['Real']);
    expect(r.chapters[0]!.subchapters[0]!.id).toBe('p_sub1');
    expect(r.bodyHtml.split('\n')[1]).toContain('<h3 class="seg subhead">');
    // empty subhead before any chapter: no implicit chapter either
    const r2 = buildSectionBodyAndToc([S(1, 'subhead', '', '', { notes: ['x'] })], 'pali+pt', map, 'p', '');
    expect(r2.chapters).toEqual([]);
  });

  it('passes per-segment note prefixes (idPrefix_s<index>), link prefix and commentary mode down to the renderer', () => {
    const segs = [S(1, 'bodytext', 'zero'), S(2, 'bodytext', 'citta mano', 'citta', { notes: ['n'] })];
    const r = buildSectionBodyAndToc(segs, 'pali+pt', new Map([['citta', '5']]), 'ID', 'link.xhtml', true);
    const second = r.bodyHtml.split('\n')[1]!;
    expect(second).toContain('href="#ID_s1_note_2_0"');
    expect(second).toContain('<span class="line pali" lang="en">'); // commentary => English base
    expect(second).toContain('<span class="line pt" lang="pt"><a epub:type="glossref" href="link.xhtml#dict_5">citta</a></span>');
    // the Pāli line itself is not linked (links there are only used when the Pāli line is forced in translation-only modes)
    expect(second).toContain('<span class="line pali" lang="en">citta mano</span>');
  });

  it('empty input yields empty output', () => {
    expect(buildSectionBodyAndToc([], 'pali+pt', map, 'p', '')).toEqual({ bodyHtml: '', chapters: [] });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('buildEpubCss', () => {
  const count = (s: string) => (s.match(/@font-face/g) || []).length;
  it('keeps font-face blocks only for the fonts that are present', () => {
    expect(count(EPUB_CSS)).toBe(2);
    const both = buildEpubCss(true, true);
    expect(both).toBe(EPUB_CSS);
    const none = buildEpubCss(false, false);
    expect(count(none)).toBe(0);
    expect(none).not.toContain('GentiumBookPlus');
    const regOnly = buildEpubCss(true, false);
    expect(count(regOnly)).toBe(1);
    expect(regOnly).toContain('GentiumBookPlus-Regular.ttf');
    expect(regOnly).not.toContain('GentiumBookPlus-Italic.ttf');
    const itaOnly = buildEpubCss(false, true);
    expect(count(itaOnly)).toBe(1);
    expect(itaOnly).toContain('GentiumBookPlus-Italic.ttf');
    expect(itaOnly).not.toContain('GentiumBookPlus-Regular.ttf');
    // the rest of the stylesheet is untouched
    expect(none).toContain('font-size: 13pt');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('sliceSegmentsByChapterRange', () => {
  const mk = (ids: Array<[number, string]>) => ids.map(([id, rend], i) => ({ id, rend, pali: `s${i}` }) as Segment);
  const all = mk([[1, 'chapter'], [2, 'bodytext'], [3, 'bodytext'], [4, 'chapter'], [5, 'bodytext'], [6, 'chapter'], [7, 'bodytext']]);
  const toc: TocEntry[] = [
    { id: 1, rend: 'chapter', text: 'C1' },
    { id: 4, rend: 'chapter', text: 'C2' },
    { id: 6, rend: 'chapter', text: 'C3' },
  ];
  const ids = (s: Segment[]) => s.map((x) => x.id);

  it('no bounds, empty chapter list or empty segment list return the input unchanged', () => {
    expect(sliceSegmentsByChapterRange(all, toc, null, null)).toBe(all);
    expect(sliceSegmentsByChapterRange(all, [], 0, 1)).toBe(all);
    expect(sliceSegmentsByChapterRange([], toc, 0, 1)).toEqual([]);
  });

  it('from/to select whole chapters (inclusive), ending right before the next chapter heading', () => {
    expect(ids(sliceSegmentsByChapterRange(all, toc, 0, 0))).toEqual([1, 2, 3]);
    expect(ids(sliceSegmentsByChapterRange(all, toc, 1, 1))).toEqual([4, 5]);
    expect(ids(sliceSegmentsByChapterRange(all, toc, 0, 1))).toEqual([1, 2, 3, 4, 5]);
    expect(ids(sliceSegmentsByChapterRange(all, toc, 1, 2))).toEqual([4, 5, 6, 7]);
    expect(ids(sliceSegmentsByChapterRange(all, toc, 2, 2))).toEqual([6, 7]);
  });

  it('open-ended ranges', () => {
    expect(ids(sliceSegmentsByChapterRange(all, toc, 1, null))).toEqual([4, 5, 6, 7]);
    expect(ids(sliceSegmentsByChapterRange(all, toc, null, 0))).toEqual([1, 2, 3]);
    expect(ids(sliceSegmentsByChapterRange(all, toc, null, 1))).toEqual([1, 2, 3, 4, 5]);
    expect(ids(sliceSegmentsByChapterRange(all, toc, null, 2))).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('a reversed range is swapped', () => {
    expect(ids(sliceSegmentsByChapterRange(all, toc, 2, 0))).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(ids(sliceSegmentsByChapterRange(all, toc, 1, 0))).toEqual([1, 2, 3, 4, 5]);
  });

  it('out-of-range indices are ignored (start -> beginning, end -> end)', () => {
    expect(ids(sliceSegmentsByChapterRange(all, toc, -1, 0))).toEqual([1, 2, 3]);
    expect(ids(sliceSegmentsByChapterRange(all, toc, 5, null))).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(ids(sliceSegmentsByChapterRange(all, toc, 1, 7))).toEqual([4, 5, 6, 7]);
    // from(1) > to(-2): swapped to from=-2 (ignored -> start) and to=1 (ends before chapter 3)
    expect(ids(sliceSegmentsByChapterRange(all, toc, 1, -2))).toEqual([1, 2, 3, 4, 5]);
  });

  it('positions are located sequentially, so repeated ids from multi-volume resets resolve to the right occurrence', () => {
    const vol = mk([[1, 'chapter'], [2, 'bodytext'], [1, 'chapter'], [2, 'bodytext'], [3, 'bodytext']]);
    const t2: TocEntry[] = [{ id: 1, rend: 'chapter', text: 'V1' }, { id: 1, rend: 'chapter', text: 'V2' }];
    expect(sliceSegmentsByChapterRange(vol, t2, 1, 1).map((s) => s.pali)).toEqual(['s2', 's3', 's4']);
    expect(sliceSegmentsByChapterRange(vol, t2, 0, 0).map((s) => s.pali)).toEqual(['s0', 's1']);
  });

  it('matches ids as strings, preferring a heading with the same rend and falling back to id-only', () => {
    const segs = mk([[1, 'bodytext'], [2, 'chapter'], [2, 'bodytext'], [3, 'bodytext']]);
    // toc id 2 with rend 'chapter' -> exact match at index 1 (not index 2)
    expect(ids(sliceSegmentsByChapterRange(segs, [{ id: '2' as any, rend: 'chapter', text: 'x' }, { id: 3, rend: 'chapter', text: 'y' }], 0, 0))).toEqual([2, 2]);
    // rend mismatch ('title' not present) -> id-only fallback finds first id 2 at index 1
    expect(ids(sliceSegmentsByChapterRange(segs, [{ id: 2, rend: 'title', text: 'x' }, { id: 3, rend: 'title', text: 'y' }], 0, 0))).toEqual([2, 2]);
  });

  it('chapters that cannot be located: unresolved start falls back to the beginning, unresolved end boundary keeps the rest', () => {
    const toc2: TocEntry[] = [{ id: 1, rend: 'chapter', text: 'C1' }, { id: 99, rend: 'chapter', text: 'ghost' }, { id: 6, rend: 'chapter', text: 'C3' }];
    // start at ghost (index 1) -> position -1 -> start 0
    expect(ids(sliceSegmentsByChapterRange(all, toc2, 1, null))).toEqual([1, 2, 3, 4, 5, 6, 7]);
    // end after chapter 0: next boundary is the ghost (-1 < start) -> not used -> everything after start
    expect(ids(sliceSegmentsByChapterRange(all, toc2, 0, 0))).toEqual([1, 2, 3, 4, 5, 6, 7]);
    // cursor does not advance past ghosts: chapter 6 still found
    expect(ids(sliceSegmentsByChapterRange(all, toc2, 2, 2))).toEqual([6, 7]);
  });

  it('end boundary before the start position is ignored', () => {
    // toc given out of document order: chapter at index 1 is located before chapter 0 -> positions [5, -1?]; construct explicit case
    const ooo: TocEntry[] = [{ id: 6, rend: 'chapter', text: 'late' }, { id: 1, rend: 'chapter', text: 'early' }];
    // 6 found at 5, then cursor=6 so id 1 is searched from 6 -> not found (-1). start=5; nextPos=-1 < 5 -> endPos stays all.length
    expect(ids(sliceSegmentsByChapterRange(all, ooo, 0, 0))).toEqual([6, 7]);
  });
});
