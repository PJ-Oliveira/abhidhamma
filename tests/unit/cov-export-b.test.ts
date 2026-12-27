import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  buildEpub,
  buildPrintHtml,
  buildSectionBodyAndToc,
  buildGlossaryHtml,
  type PartExportSection,
  type LangMode,
} from '../../src/export.js';
import type { Segment } from '../../src/types.js';
import { IN_BROWSER } from '../setup/environment.js';
import { dec, enc, freshExport, jsonResponse, parseXml, TTF, TTF_ITA, unzip, zipMap } from './cov-export-helpers.js';

const aType = (d: Document, t: string) => Array.from(d.getElementsByTagName('a')).find((a) => a.getAttribute('epub:type') === t)!;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const SEGS: Segment[] = [
  { id: 1, rend: 'chapter', pali: 'Ch One', pt: 'Cap Um', en: 'Chap One', es: 'Cap Uno' },
  { id: 2, rend: 'subhead', pali: 'Sub One', pt: 'Sub Um', en: 'Sub One EN', es: 'Sub Uno' },
  { id: 3, rend: 'bodytext', pali: 'kusala dhamma', pt: 'hábil fenômeno', en: 'skilful phenomenon', es: 'hábil fenómeno' },
];

const sectionFor = (segs: Segment[], mode: LangMode, prefix: string, map = new Map<string, string>(), link = '') => {
  const r = buildSectionBodyAndToc(segs, mode, map, prefix, link);
  return { ...r, prefix };
};

// ─────────────────────────────────────────────────────────────────────────────
describe('buildPrintHtml', () => {
  it('single document: cover, chapter TOC with nested subchapters, body with anchors, print script; language-specific labels (pt)', () => {
    const html = buildPrintHtml(SEGS, 'My <Work>', 'pali+pt', '', new Map(), 'Nina van Gorkom', 'abhidhamma');
    expect(html.startsWith('<!DOCTYPE html>\n<html lang="pt">')).toBe(true);
    expect(html).toContain('<meta charset="utf-8"/>');
    expect(html).not.toContain('<base '); // it would send the links of the contents list to the site
    expect(html).toContain('<meta name="author" content="Nina van Gorkom"/>');
    expect(html).toContain('<title>My &lt;Work&gt;</title>');
    expect(html).toContain('<div class="print-cover">\n  <h1>My &lt;Work&gt;</h1>\n  <p class="subtitle">Edição Tipiṭaka Chaṭṭha Saṅgāyana — Pāḷi &amp; Tradução</p>\n  <p class="author">Nina van Gorkom</p>\n</div>');
    expect(html).toContain('<nav class="print-toc" id="toc_top">\n  <h1>Índice Geral (Partes, Capítulos e Subcapítulos)</h1>');
    expect(html).toContain(
      '<ol>\n<li><a class="toc-ch-link" href="#doc_ch1">Ch One — Cap Um</a>\n<ol>\n<li><a class="toc-sub-link toc-sub-label" href="#doc_sub1">Sub One — Sub Um</a></li>\n</ol>\n</li>\n</ol>'
    );
    expect(html).toContain('<h2 class="seg chapter" id="doc_ch1">');
    expect(html).toContain('<h3 class="seg subhead" id="doc_sub1">');
    expect(html).toContain('<main>\n');
    expect(html).toContain('window.setTimeout'.replace('window.', '') ? 'setTimeout(function() { window.print(); }, 450);' : '');
    expect(html.trimEnd().endsWith('</script>\n</body>\n</html>')).toBe(true);
    // no glossary entry in the TOC and no glossary section
    expect(html).not.toContain('glossary_title');
  });

  it('adds the glossary to the TOC and body when glossary HTML is supplied', () => {
    const g = buildGlossaryHtml([{ h: 'kusala', en: 'skilful', pt: 'hábil' }], 'pali+en+pt', new Map());
    const html = buildPrintHtml(SEGS, 'W', 'pali+en+pt', g, new Map());
    expect(html).toContain('\n<ol><li><a class="toc-part-title" href="#glossary_title">Glossário Pāḷi</a></li></ol>');
    expect(html).toContain('<section class="glossary-appendix"');
    // glossary body sits after </main>
    expect(html.indexOf('</main>')).toBeLessThan(html.indexOf('<section class="glossary-appendix"'));
  });

  it('document language and cover/TOC labels follow the language mode (en, es)', () => {
    const en = buildPrintHtml(SEGS, 'W', 'en', '', new Map());
    expect(en).toContain('<html lang="en">');
    expect(en).toContain('<p class="subtitle">Tipiṭaka Chaṭṭha Saṅgāyana Edition — Translation</p>');
    expect(en).toContain('<h1>Table of Contents (Parts, Chapters &amp; Sections)</h1>');
    expect(buildPrintHtml(SEGS, 'W', 'pali+en', '', new Map())).toContain('Edition — Pāḷi &amp; Translation</p>');
    expect(buildPrintHtml(SEGS, 'W', 'pt', '', new Map())).toContain('Saṅgāyana — Tradução</p>');
    expect(buildPrintHtml(SEGS, 'W', 'es', '', new Map())).toContain('Saṅgāyana — Traducción</p>');
    // a modern book is not an edition of the Tipiṭaka
    expect(buildPrintHtml(SEGS, 'W', 'pali+es', '', new Map(), 'A', 'comentarios')).toContain('<p class="subtitle">Comentarios y Estudios Contemporáneos</p>');
    const es = buildPrintHtml(SEGS, 'W', 'pali+es', '', new Map());
    expect(es).toContain('<html lang="es">');
    expect(es).toContain('<p class="subtitle">Edición Tipiṭaka Chaṭṭha Saṅgāyana — Pāḷi y Traducción</p>');
    expect(es).toContain('<h1>Índice General (Partes, Capítulos y Subcapítulos)</h1>');
  });

  it('the author is the one of the work, else that of its group, else the tradition', () => {
    const a = (author?: string, g?: string) => buildPrintHtml(SEGS, 'W', 'en', '', new Map(), author, g).match(/<meta name="author" content="([^"]*)"/)![1];
    expect(a('Robert Kirkpatrick', 'comentarios')).toBe('Robert Kirkpatrick');
    expect(a(undefined, 'abhidhamma')).toBe('Tipiṭaka (Chaṭṭha Saṅgāyana) · Ācariya Buddhaghosa · Ācariya Dhammapāla');
    expect(a(undefined, 'visuddhimagga')).toBe('Bhadantācariya Buddhaghosa · Ācariya Dhammapāla');
    expect(a(undefined, 'outros')).toBe('Ācariya Buddhadatta · Ācariya Anuruddha');
    expect(a(undefined, 'nope')).toBe('Abhidhamma Piṭaka Tradition');
    expect(a()).toBe('Abhidhamma Piṭaka Tradition');
  });

  it('commentary group renders the Pāḷi field as English base text', () => {
    const html = buildPrintHtml(SEGS, 'W', 'pali+pt', '', new Map(), undefined, 'comentarios');
    expect(html).toContain('<span class="line pali" lang="en">Ch One</span>');
    const canon = buildPrintHtml(SEGS, 'W', 'pali+pt', '', new Map(), undefined, 'abhidhamma');
    expect(canon).toContain('<span class="line pali" lang="pi">Ch One</span>');
  });

  it('chapter-less documents have an empty TOC list (only the optional glossary link)', () => {
    const noCh: Segment[] = [{ id: 1, rend: 'bodytext', pali: 'x', pt: 'y' } as Segment];
    const html = buildPrintHtml(noCh, 'W', 'pali+pt', '', new Map());
    expect(html).toContain('<h1>Índice Geral (Partes, Capítulos e Subcapítulos)</h1>\n  \n</nav>');
    const withG = buildPrintHtml(noCh, 'W', 'pali+pt', '<section id="g"></section>', new Map());
    expect(withG).toContain('\n  \n<ol><li><a class="toc-part-title" href="#glossary_title">Glossário Pāḷi</a></li></ol>\n</nav>');
  });

  it('multi-part documents: part TOC with chapter lists (links without file prefix), part banners and bodies, optional glossary item', () => {
    const s1 = sectionFor(SEGS, 'pali+pt', 'part_mula');
    const s2 = sectionFor([{ id: 9, rend: 'bodytext', pali: 'only body', pt: 'só corpo' } as Segment], 'pali+pt', 'part_attha');
    const parts: PartExportSection[] = [
      { partKey: 'mula', partTitle: 'Mūla <1>', fileId: 'part_mula', href: 'part_mula.xhtml', chapters: s1.chapters, bodyHtml: s1.bodyHtml },
      { partKey: 'attha', partTitle: 'Aṭṭhakathā', fileId: 'part_attha', href: 'part_attha.xhtml', chapters: s2.chapters, bodyHtml: s2.bodyHtml },
    ];
    const html = buildPrintHtml([], 'Title', 'pali+pt', '', new Map(), undefined, 'abhidhamma', parts);
    expect(html).toContain(
      '<ol>\n<li><a class="toc-part-title" href="#part_mula_top">Mūla &lt;1&gt;</a>\n<ol>\n<li><a class="toc-ch-link" href="#part_mula_ch1">Ch One — Cap Um</a>\n<ol>\n<li><a class="toc-sub-link toc-sub-label" href="#part_mula_sub1">Sub One — Sub Um</a></li>\n</ol>\n</li>\n</ol></li>\n<li><a class="toc-part-title" href="#part_attha_top">Aṭṭhakathā</a></li>\n</ol>'
    );
    expect(html).toContain('<section class="part-section" id="part_mula_top">');
    expect(html).toContain('<h2>Mūla &lt;1&gt;</h2>\n            <div class="part-meta">Title</div>');
    expect(html).toContain('<section class="part-section" id="part_attha_top">');
    expect(html.indexOf('part_mula_top">\n')).toBeLessThan(html.indexOf('id="part_attha_top"'));
    expect(html).toContain('only body');
    expect(html).not.toContain('glossary_title');
    const withG = buildPrintHtml([], 'Title', 'pali+pt', '<section id="glossary_section"><h2 id="glossary_title"></h2></section>', new Map(), undefined, 'abhidhamma', parts);
    expect(withG).toContain('<li><a class="toc-part-title" href="#part_attha_top">Aṭṭhakathā</a></li>\n<li><a class="toc-part-title" href="#glossary_title">Glossário Pāḷi</a></li>\n</ol>');
  });

  it('an empty partSections array falls back to the segment-derived single document', () => {
    const html = buildPrintHtml(SEGS, 'T', 'pali+pt', '', new Map(), 'w', 'abhidhamma', []);
    expect(html).toContain('id="doc_ch1"');
    expect(html).not.toContain('class="part-section"');
  });

  it('embedded fonts: data URIs replace file URLs individually; without them the document base is used', () => {
    const plain = buildPrintHtml(SEGS, 'T', 'en', '', new Map());
    expect(plain).toContain(`src: url('${location.origin}/fonts/GentiumBookPlus-Regular.ttf') format('truetype');`);
    expect(plain).toContain(`src: url('${location.origin}/fonts/GentiumBookPlus-Italic.ttf') format('truetype');`);
    const both = buildPrintHtml(SEGS, 'T', 'en', '', new Map(), undefined, undefined, undefined, { regDataUri: 'data:R', itaDataUri: 'data:I' });
    expect(both).toContain("src: url('data:R') format('truetype');");
    expect(both).toContain("src: url('data:I') format('truetype');");
    const regOnly = buildPrintHtml(SEGS, 'T', 'en', '', new Map(), undefined, undefined, undefined, { regDataUri: 'data:R' });
    expect(regOnly).toContain("src: url('data:R') format('truetype');");
    expect(regOnly).toContain(`src: url('${location.origin}/fonts/GentiumBookPlus-Italic.ttf')`);
    const itaOnly = buildPrintHtml(SEGS, 'T', 'en', '', new Map(), undefined, undefined, undefined, { itaDataUri: 'data:I' });
    expect(itaOnly).toContain(`src: url('${location.origin}/fonts/GentiumBookPlus-Regular.ttf')`);
    expect(itaOnly).toContain("src: url('data:I') format('truetype');");
    const empty = buildPrintHtml(SEGS, 'T', 'en', '', new Map(), undefined, undefined, undefined, {});
    expect(empty).toContain(`${location.origin}/fonts/GentiumBookPlus-Regular.ttf`);
  });
});

// A real browser does not let anyone replace `window`.
describe.skipIf(IN_BROWSER)('document base URL (getBaseHref) as seen in the font links of the print HTML', () => {
  const baseOf = (html: string) => html.match(/url\('([^']*)fonts\/GentiumBookPlus-Regular\.ttf'\)/)![1];
  it('http(s) locations use origin + directory of the pathname', () => {
    vi.stubGlobal('window', { location: { href: 'https://example.org/a/b/index.html', origin: 'https://example.org', pathname: '/a/b/index.html' } });
    const html = buildPrintHtml(SEGS, 'T', 'en', '', new Map());
    expect(baseOf(html)).toBe('https://example.org/a/b/');
    expect(html).toContain("url('https://example.org/a/b/fonts/GentiumBookPlus-Regular.ttf')");
  });
  it('root path keeps a single trailing slash', () => {
    vi.stubGlobal('window', { location: { href: 'http://h.test/', origin: 'http://h.test', pathname: '/' } });
    expect(baseOf(buildPrintHtml(SEGS, 'T', 'en', '', new Map()))).toBe('http://h.test/');
  });
  it('non-http locations (file:, about:) use "./"', () => {
    vi.stubGlobal('window', { location: { href: 'file:///tmp/site/index.html', origin: 'null', pathname: '/tmp/site/index.html' } });
    const html = buildPrintHtml(SEGS, 'T', 'en', '', new Map());
    expect(baseOf(html)).toBe('./');
    expect(html).toContain("url('./fonts/GentiumBookPlus-Regular.ttf')");
  });
  it('a missing window.location uses "./"', () => {
    vi.stubGlobal('window', { location: null });
    expect(baseOf(buildPrintHtml(SEGS, 'T', 'en', '', new Map()))).toBe('./');
  });
  it('a missing window uses "./"', () => {
    vi.stubGlobal('window', undefined);
    expect(baseOf(buildPrintHtml(SEGS, 'T', 'en', '', new Map()))).toBe('./');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('buildEpub (single work)', () => {
  const NOW = new Date('2026-03-04T05:06:07.890Z');
  const parseOpf = (xml: string) => parseXml(xml, 'application/xml');

  function build(over: { segs?: Segment[]; title?: string; mode?: LangMode; glossary?: string; map?: Map<string, string>; reg?: Uint8Array; ita?: Uint8Array; author?: string; group?: string; parts?: PartExportSection[] } = {}) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    return buildEpub(
      over.segs ?? SEGS,
      over.title ?? 'Work "T"',
      over.mode ?? 'pali+pt',
      over.glossary ?? '',
      over.map ?? new Map(),
      over.reg ?? new Uint8Array(),
      over.ita ?? new Uint8Array(),
      over.author,
      over.group,
      over.parts
    );
  }

  it('package layout: mimetype first (stored, no flags), container, opf, ncx, nav, css, content; no fonts or glossary by default', () => {
    const items = unzip(build());
    expect(items.map((i) => i.name)).toEqual(['mimetype', 'META-INF/container.xml', 'OEBPS/content.opf', 'OEBPS/toc.ncx', 'OEBPS/nav.xhtml', 'OEBPS/style.css', 'OEBPS/content.xhtml']);
    expect(items[0]!.text).toBe('application/epub+zip');
    expect(items[0]!.flags).toBe(0);
    expect(items[1]!.text).toContain('<rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>');
    parseXml(items[1]!.text, 'application/xml');
  });

  it('content.opf: metadata (title escaped, creator, language, deterministic identifier and modified timestamp), manifest and spine', () => {
    const z = zipMap(build({ author: 'Nina van Gorkom', group: 'comentarios' }));
    const doc = parseOpf(z['OEBPS/content.opf']!.text);
    expect(doc.querySelector('package')!.getAttribute('version')).toBe('3.0');
    expect(doc.getElementsByTagName('dc:title')[0]!.textContent).toBe('Work "T"');
    expect(doc.getElementsByTagName('dc:creator')[0]!.textContent).toBe('Nina van Gorkom');
    expect(doc.getElementsByTagName('dc:language')[0]!.textContent).toBe('pt');
    const uid = doc.getElementsByTagName('dc:identifier')[0]!;
    expect(uid.getAttribute('id')).toBe('uid');
    expect(uid.textContent).toBe(`abhidhamma-export-${NOW.getTime()}`);
    expect(doc.querySelector('package')!.getAttribute('unique-identifier')).toBe('uid');
    expect(doc.getElementsByTagName('meta')[0]!.textContent).toBe('2026-03-04T05:06:07Z');
    const manifest = Array.from(doc.querySelectorAll('manifest > item')).map((i) => [i.getAttribute('id'), i.getAttribute('href'), i.getAttribute('media-type'), i.getAttribute('properties')]);
    expect(manifest).toEqual([
      ['nav', 'nav.xhtml', 'application/xhtml+xml', 'nav'],
      ['css', 'style.css', 'text/css', null],
      ['ncx', 'toc.ncx', 'application/x-dtbncx+xml', null],
      ['content', 'content.xhtml', 'application/xhtml+xml', null],
    ]);
    expect(doc.querySelector('spine')!.getAttribute('toc')).toBe('ncx');
    expect(Array.from(doc.querySelectorAll('spine > itemref')).map((i) => i.getAttribute('idref'))).toEqual(['nav', 'content']);
  });

  it('fonts are packaged and listed only when non-empty (independently)', () => {
    const none = zipMap(build());
    expect(Object.keys(none).some((n) => n.includes('fonts/'))).toBe(false);
    expect(none['OEBPS/content.opf']!.text).not.toContain('font-reg');
    expect(none['OEBPS/style.css']!.text).not.toContain('@font-face');

    const both = zipMap(build({ reg: TTF, ita: TTF_ITA }));
    expect(Array.from(both['OEBPS/fonts/GentiumBookPlus-Regular.ttf']!.data)).toEqual(Array.from(TTF));
    expect(Array.from(both['OEBPS/fonts/GentiumBookPlus-Italic.ttf']!.data)).toEqual(Array.from(TTF_ITA));
    expect(both['OEBPS/content.opf']!.text).toContain('<item id="font-reg" href="fonts/GentiumBookPlus-Regular.ttf" media-type="font/ttf"/>');
    expect(both['OEBPS/content.opf']!.text).toContain('<item id="font-ita" href="fonts/GentiumBookPlus-Italic.ttf" media-type="font/ttf"/>');
    expect((both['OEBPS/style.css']!.text.match(/@font-face/g) || []).length).toBe(2);

    const regOnly = zipMap(build({ reg: TTF }));
    expect(regOnly['OEBPS/fonts/GentiumBookPlus-Italic.ttf']).toBeUndefined();
    expect(regOnly['OEBPS/content.opf']!.text).toContain('font-reg');
    expect(regOnly['OEBPS/content.opf']!.text).not.toContain('font-ita');
    expect(regOnly['OEBPS/style.css']!.text).toContain('GentiumBookPlus-Regular.ttf');
    expect(regOnly['OEBPS/style.css']!.text).not.toContain('GentiumBookPlus-Italic.ttf');

    const itaOnly = zipMap(build({ ita: TTF_ITA }));
    expect(itaOnly['OEBPS/fonts/GentiumBookPlus-Regular.ttf']).toBeUndefined();
    expect(itaOnly['OEBPS/content.opf']!.text).toContain('font-ita');
    expect(itaOnly['OEBPS/content.opf']!.text).not.toContain('font-reg');
  });

  it('glossary page, manifest/spine entries, nav + landmarks links and NCX point appear only for a non-blank glossary', () => {
    const g = buildGlossaryHtml([{ h: 'kusala', en: 'skilful', pt: 'hábil' }], 'pali+pt', new Map());
    const z = zipMap(build({ glossary: g }));
    const gl = z['OEBPS/glossary.xhtml']!.text;
    parseXml(gl);
    expect(gl).toContain('<body epub:type="backmatter">');
    expect(gl).toContain('<title>Glossário Pāḷi</title>');
    expect(gl).toContain('<a class="back-to-toc" href="nav.xhtml">↑ Voltar ao Índice Geral</a>');
    const opf = z['OEBPS/content.opf']!.text;
    expect(opf).toContain('<item id="glossary" href="glossary.xhtml" media-type="application/xhtml+xml"/>');
    expect(opf).toContain('<itemref idref="glossary"/>');
    const nav = parseXml(z['OEBPS/nav.xhtml']!.text);
    const tocLinks = Array.from(nav.querySelectorAll('nav#toc a, nav a')).map((a) => a.getAttribute('href'));
    expect(tocLinks).toContain('glossary.xhtml');
    expect(z['OEBPS/nav.xhtml']!.text).toContain('<li><a epub:type="glossary" href="glossary.xhtml">Glossário Pāḷi</a></li>');
    const ncx = z['OEBPS/toc.ncx']!.text;
    expect(ncx).toContain('<navPoint id="nav_glossary" playOrder="');
    // chapter links in content use the glossary page for term links
    const content = z['OEBPS/content.xhtml']!.text;
    expect(content).toBeTruthy();
    // whitespace-only glossary counts as none
    const blank = zipMap(build({ glossary: ' \n\t ' }));
    expect(blank['OEBPS/glossary.xhtml']).toBeUndefined();
    expect(blank['OEBPS/content.opf']!.text).not.toContain('glossary');
    expect(blank['OEBPS/nav.xhtml']!.text).not.toContain('glossary');
    expect(blank['OEBPS/toc.ncx']!.text).not.toContain('glossary');
  });

  it('segment-derived content page: well-formed XHTML with header box, back links, local TOC and anchored headings (language pt)', () => {
    const z = zipMap(build({ group: 'abhidhamma', work: 'dhs', title: 'Dhammasaṅgaṇī' }));
    const page = z['OEBPS/content.xhtml']!.text;
    const doc = parseXml(page);
    expect(doc.documentElement.getAttribute('lang')).toBe('pt');
    expect(doc.documentElement.getAttribute('xml:lang')).toBe('pt');
    expect(doc.querySelector('title')!.textContent).toBe('Dhammasaṅgaṇī — Dhammasaṅgaṇī');
    expect(doc.querySelector('.breadcrumb-line')!.textContent).toBe('Abhidhamma Piṭaka (Textos Canônicos, Comentários e Subcomentários)');
    expect(doc.querySelector('#title_header')!.textContent).toBe('Dhammasaṅgaṇī');
    expect(doc.querySelector('.part-subtitle')!.textContent).toBe('Dhammasaṅgaṇī');
    expect(Array.from(doc.querySelectorAll('a.back-to-toc')).map((a) => [a.getAttribute('href'), a.textContent])).toEqual([
      ['nav.xhtml', '↑ Ir para o Índice Geral'],
      ['nav.xhtml', '↑ Voltar ao Índice Geral'],
    ]);
    expect(doc.querySelector('.local-toc h2')!.textContent).toBe('Sumário desta Parte (Capítulos e Subcapítulos)');
    expect(Array.from(doc.querySelectorAll('.local-toc a')).map((a) => [a.getAttribute('href'), a.textContent])).toEqual([
      ['#content_ch1', 'Ch One — Cap Um'],
      ['#content_sub1', 'Sub One — Sub Um'],
    ]);
    expect(doc.getElementById('content_ch1')!.tagName.toLowerCase()).toBe('h2');
    expect(doc.getElementById('content_sub1')!.tagName.toLowerCase()).toBe('h3');
    expect(doc.getElementById('content_top')!.getAttribute('epub:type')).toBe('part');
  });

  it('derived pages link glossary terms to glossary.xhtml only when a glossary exists', () => {
    const g = buildGlossaryHtml([{ h: 'kusala', en: 'skilful', pt: 'hábil' }], 'pali+pt', new Map([['kusala', '0']]));
    const map = new Map([['kusala', '0']]);
    const segs: Segment[] = [{ id: 3, rend: 'bodytext', pali: 'kusala', pt: 'x' } as Segment];
    const withG = zipMap(build({ segs, glossary: g, map, mode: 'pali+pt' }));
    // the pali line is only linked when forced; use a translation-only mode to force it
    const forced = zipMap(build({ segs, glossary: g, map, mode: 'pt' }));
    expect(forced['OEBPS/content.xhtml']!.text).toContain('href="glossary.xhtml#dict_0">kusala</a>');
    const noG = zipMap(build({ segs, glossary: '', map, mode: 'pt' }));
    expect(noG['OEBPS/content.xhtml']!.text).toContain('href="#dict_0">kusala</a>');
    expect(withG['OEBPS/content.xhtml']!.text).toBeTruthy();
  });

  it('chapter-less derived pages have no local TOC block', () => {
    const z = zipMap(build({ segs: [{ id: 1, rend: 'bodytext', pali: 'x', pt: 'y' } as Segment] }));
    expect(z['OEBPS/content.xhtml']!.text).not.toContain('local-toc');
    expect(parseXml(z['OEBPS/nav.xhtml']!.text).querySelector('nav#toc > ol > li')!.textContent!.trim()).toBe('Work "T"');
  });

  it('nav.xhtml: header (group title or default, title, author), analytical TOC with chapter tree, landmarks', () => {
    const z = zipMap(build({ group: 'visuddhimagga', mode: 'pali+en+es' }));
    const nav = parseXml(z['OEBPS/nav.xhtml']!.text);
    expect(nav.documentElement.getAttribute('lang')).toBe('es');
    expect(nav.querySelector('.breadcrumb-line')!.textContent).toBe('Visuddhimagga (El Camino de la Purificación y Mahāṭīkā)');
    expect(nav.querySelector('.part-header-box h1')!.textContent).toBe('Work "T"');
    expect(nav.querySelector('.part-subtitle')!.textContent).toBe('Bhadantācariya Buddhaghosa · Ācariya Dhammapāla');
    expect(nav.querySelector('nav#toc h1')!.textContent).toBe('Índice Analítico (Partes, Capítulos y Subcapítulos)');
    const parts = nav.querySelectorAll('nav#toc > ol > li');
    expect(parts).toHaveLength(1);
    expect(parts[0]!.querySelector('a.toc-part-label')!.getAttribute('href')).toBe('content.xhtml');
    expect(Array.from(parts[0]!.querySelectorAll(':scope > ol a')).map((a) => a.getAttribute('href'))).toEqual(['content.xhtml#content_ch1', 'content.xhtml#content_sub1']);
    const lm = Array.from(nav.querySelectorAll('nav[hidden] a')).map((a) => [a.getAttribute('epub:type'), a.getAttribute('href'), a.textContent]);
    expect(lm).toEqual([
      ['toc', 'nav.xhtml', 'Índice'],
      ['bodymatter', 'content.xhtml', 'Inicio del Texto'],
    ]);
    // default breadcrumb without a group
    const noGroup = parseXml(zipMap(build())['OEBPS/nav.xhtml']!.text);
    expect(noGroup.querySelector('.breadcrumb-line')!.textContent).toBe('Abhidhamma Piṭaka');
    expect(noGroup.querySelector('.part-subtitle')!.textContent).toBe('Abhidhamma Piṭaka Tradition');
  });

  it('toc.ncx: sequential playOrder (part, chapters, subchapters, then glossary), uid and depth, escaped labels', () => {
    const g = buildGlossaryHtml([{ h: 'kusala', en: 'skilful', pt: 'hábil' }], 'pali+pt', new Map());
    const z = zipMap(build({ glossary: g, title: 'A & B' }));
    const ncx = parseXml(z['OEBPS/toc.ncx']!.text, 'application/xml');
    const points = Array.from(ncx.getElementsByTagName('navPoint')).map((p) => [p.getAttribute('id'), p.getAttribute('playOrder'), p.getElementsByTagName('text')[0]!.textContent, p.getElementsByTagName('content')[0]!.getAttribute('src')]);
    expect(points).toEqual([
      ['nav_content', '1', 'A & B', 'content.xhtml'],
      ['content_ch1', '2', 'Ch One — Cap Um', 'content.xhtml#content_ch1'],
      ['content_sub1', '3', 'Sub One — Sub Um', 'content.xhtml#content_sub1'],
      ['nav_glossary', '4', 'Glossário Pāḷi', 'glossary.xhtml'],
    ]);
    expect(ncx.querySelector('meta[name="dtb:uid"]')!.getAttribute('content')).toBe(`abhidhamma-export-${NOW.getTime()}`);
    expect(ncx.querySelector('meta[name="dtb:depth"]')!.getAttribute('content')).toBe('3');
    expect(ncx.getElementsByTagName('docTitle')[0]!.textContent).toBe('A & B');
  });

  it('multiple provided part sections become separate pages in manifest/spine/NCX/nav order, ignoring the segments argument', () => {
    const a = sectionFor(SEGS, 'pali+en', 'part_mula');
    const b = sectionFor([{ id: 1, rend: 'bodytext', pali: 'body', en: 'b' } as Segment], 'pali+en', 'part_attha');
    const parts: PartExportSection[] = [
      { partKey: 'mula', partTitle: 'Mūla', fileId: 'part_mula', href: 'part_mula.xhtml', chapters: a.chapters, bodyHtml: a.bodyHtml },
      { partKey: 'attha', partTitle: 'Aṭṭhakathā', fileId: 'part_attha', href: 'part_attha.xhtml', chapters: b.chapters, bodyHtml: b.bodyHtml },
    ];
    const items = unzip(build({ segs: [], mode: 'pali+en', parts, group: 'abhidhamma', title: 'Multi' }));
    expect(items.map((i) => i.name)).toEqual([
      'mimetype', 'META-INF/container.xml', 'OEBPS/content.opf', 'OEBPS/toc.ncx', 'OEBPS/nav.xhtml', 'OEBPS/style.css', 'OEBPS/part_mula.xhtml', 'OEBPS/part_attha.xhtml',
    ]);
    const z = zipMap(build({ segs: [], mode: 'pali+en', parts, group: 'abhidhamma', title: 'Multi' }));
    const opf = parseOpf(z['OEBPS/content.opf']!.text);
    expect(Array.from(opf.querySelectorAll('spine > itemref')).map((i) => i.getAttribute('idref'))).toEqual(['nav', 'part_mula', 'part_attha']);
    expect(opf.getElementsByTagName('dc:language')[0]!.textContent).toBe('en');
    const nav = parseXml(z['OEBPS/nav.xhtml']!.text);
    expect(Array.from(nav.querySelectorAll('nav#toc > ol > li > a.toc-part-label')).map((x) => [x.getAttribute('href'), x.textContent])).toEqual([
      ['part_mula.xhtml', 'Mūla'],
      ['part_attha.xhtml', 'Aṭṭhakathā'],
    ]);
    // landmark start points at the first part
    expect(aType(nav, 'bodymatter').getAttribute('href')).toBe('part_mula.xhtml');
    const page = parseXml(z['OEBPS/part_attha.xhtml']!.text);
    expect(page.querySelector('.part-subtitle')!.textContent).toBe('Aṭṭhakathā');
    expect(page.querySelector('#title_header')!.textContent).toBe('Multi');
    // part without chapters: no local toc, NCX part point has no children
    expect(z['OEBPS/part_attha.xhtml']!.text).not.toContain('local-toc');
    const ncx = parseXml(z['OEBPS/toc.ncx']!.text, 'application/xml');
    expect(Array.from(ncx.getElementsByTagName('navPoint')).map((p) => p.getAttribute('id'))).toEqual(['nav_part_mula', 'part_mula_ch1', 'part_mula_sub1', 'nav_part_attha']);
    expect(Array.from(ncx.getElementsByTagName('navPoint')).map((p) => p.getAttribute('playOrder'))).toEqual(['1', '2', '3', '4']);
    // English labels
    expect(z['OEBPS/part_mula.xhtml']!.text).toContain('↑ Go to Table of Contents');
    expect(z['OEBPS/part_mula.xhtml']!.text).toContain('Contents of this Part (Chapters &amp; Subchapters)');
  });

  it('an empty parts array behaves like no parts', () => {
    const z = zipMap(build({ parts: [] }));
    expect(z['OEBPS/content.xhtml']).toBeDefined();
  });

  it('style.css equals the stylesheet for the packaged fonts', () => {
    const z = zipMap(build({ reg: TTF, ita: new Uint8Array() }));
    expect(z['OEBPS/style.css']!.text).toContain('GentiumBookPlus-Regular.ttf');
    expect(z['OEBPS/style.css']!.text).not.toContain('GentiumBookPlus-Italic.ttf');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Full-corpus builders with a mocked network
// ─────────────────────────────────────────────────────────────────────────────

const GLOSSARY = {
  entries: [
    { h: 'kusala', pos: 'adj.', en: 'wholesome', pt: 'hábil', es: 'hábil' },
    { h: 'dhamma', en: 'phenomenon', pt: 'fenômeno', es: 'fenómeno' },
    { h: 'unused', en: 'unused', pt: 'não usado' },
  ],
};
const WORKS: Record<string, Segment[]> = {
  'dhs/m1.json': [
    { id: 1, rend: 'chapter', pali: 'Mula Chapter', pt: 'Capítulo Mūla', en: 'Root Chapter', es: 'Capítulo Raíz' },
    { id: 2, rend: 'subhead', pali: 'Mula Sub', pt: 'Sub Mūla', en: 'Root Sub', es: 'Sub Raíz' },
    { id: 3, rend: 'bodytext', pali: 'kusala dhamma', pt: 'texto', en: 'text', es: 'texto' },
  ],
  'dhs/m2.json': [{ id: 4, rend: 'bodytext', pali: 'second chunk', pt: 'segundo', en: 'second', es: 'segundo' }],
  'dhs/a.json': [{ id: 1, rend: 'bodytext', pali: 'attha body', pt: 'corpo', en: 'body', es: 'cuerpo' }],
  'tbp/t.json': [{ id: 1, rend: 'chapter', pali: 'Preface', pt: 'Prefácio', en: 'Preface', es: 'Prefacio' }],
  'zw/z.json': [{ id: 1, rend: 'chapter', pali: 'Custom', pt: 'Personalizado', en: 'Custom', es: 'Personalizado' }],
};

const MANIFEST: any = {
  groups: {
    zzz_custom: [{ id: 'zw', title: 'Z Work', parts: { mula: { label: 'Custom Label', count: 1, files: ['z.json'], toc: [] } } }],
    comentarios: [{ id: 'tbp', title: 'The Buddhas Path', author: 'Nina van Gorkom', parts: { texto: { label: 'Texto', count: 1, files: ['t.json'], toc: [] } } }],
    outros: [],
    abhidhamma: [
      {
        id: 'dhs',
        title: 'Dhammasaṅgaṇī',
        parts: {
          zzextra: { label: 'Extra', count: 1, files: [], toc: [] },
          attha: { label: 'Aṭṭhakathā', count: 1, files: ['a.json'], toc: [] },
          aaa: { label: 'Alpha', count: 1, files: [], toc: [] },
          mula: { label: 'Mūla', count: 2, files: ['m1.json', 'm2.json'], toc: [] },
          ghost: undefined,
        },
      },
      { id: 'empty-work', title: 'Empty Work', parts: { mula: { label: 'M', count: 0, files: [], toc: [] } } },
    ],
  },
};

function stubNetwork(opts: { glossary?: 'ok' | 'fail' | 'throw' | 'noentries'; fonts?: 'ok' | 'fail' | 'throw' | 'italicFail' | 'italicThrow'; log?: string[] } = {}) {
  const g = opts.glossary ?? 'ok';
  const f = opts.fonts ?? 'ok';
  const fn = vi.fn(async (url: RequestInfo | URL) => {
    const u = String(url);
    opts.log?.push(u);
    if (u === 'data/dictionary/common_pali.json') {
      if (g === 'throw') throw new Error('glossary down');
      if (g === 'fail') return new Response('x', { status: 500 });
      if (g === 'noentries') return jsonResponse({});
      return jsonResponse(GLOSSARY);
    }
    if (u === 'fonts/GentiumBookPlus-Regular.ttf') {
      if (f === 'throw') throw new Error('font net down');
      if (f === 'fail') return new Response('x', { status: 404 });
      return new Response(TTF, { status: 200 });
    }
    if (u === 'fonts/GentiumBookPlus-Italic.ttf') {
      if (f === 'italicThrow') throw new Error('italic down');
      if (f === 'italicFail' || f === 'fail') return new Response('x', { status: 404 });
      return new Response(TTF_ITA, { status: 200 });
    }
    const m = u.match(/^data\/works\/([^/]+)\/(.+)$/);
    if (m) {
      const key = `${m[1]}/${m[2]}`;
      if (m[2] === 'throws.json') throw new Error('chunk exploded');
      const body = WORKS[key];
      if (!body) return new Response('nope', { status: 404 });
      return jsonResponse(body);
    }
    return new Response('?', { status: 404 });
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

describe('buildFullCorpusEpub', () => {
  async function run(mode: LangMode, net: Parameters<typeof stubNetwork>[0] = {}, manifest: any = MANIFEST, uiLang: 'pt' | 'en' | 'es' = 'en') {
    const { exp, settings } = await freshExport();
    settings.uiLang = uiLang;
    stubNetwork(net);
    const progress: string[] = [];
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const bytes = await exp.buildFullCorpusEpub(manifest, mode, (m) => progress.push(m));
    return { bytes, z: zipMap(bytes), progress, items: unzip(bytes) };
  }

  it('file layout: canonical group order, canonical part order, unknown groups/parts after, empty parts/works omitted', async () => {
    const { items } = await run('pali+pt');
    expect(items.map((i) => i.name)).toEqual([
      'mimetype', 'META-INF/container.xml', 'OEBPS/content.opf', 'OEBPS/toc.ncx', 'OEBPS/nav.xhtml', 'OEBPS/style.css', 'OEBPS/glossary.xhtml',
      'OEBPS/fonts/GentiumBookPlus-Regular.ttf', 'OEBPS/fonts/GentiumBookPlus-Italic.ttf',
      'OEBPS/work_001_mula.xhtml', 'OEBPS/work_001_attha.xhtml',
      'OEBPS/work_003_texto.xhtml', 'OEBPS/work_004_mula.xhtml',
    ]);
  });

  it('progress messages: embedding fonts, one per work (in processing order), then finalising', async () => {
    const { progress } = await run('pali+pt', {}, MANIFEST, 'pt');
    expect(progress).toEqual([
      'Incorporando fonte tipográfica Pāḷi (Gentium Book Plus 13pt)…',
      'Processando: Dhammasaṅgaṇī…',
      'Processando: Empty Work…',
      'Processando: The Buddhas Path…',
      'Processando: Z Work…',
      'Finalizando pacote EPUB 3…',
    ]);
    const en = await run('pali+en', {}, MANIFEST, 'en');
    expect(en.progress[0]).toBe('Embedding Pāḷi typeface (Gentium Book Plus 13pt)…');
    expect(en.progress[1]).toBe('Processing: Dhammasaṅgaṇī…');
    expect(en.progress[en.progress.length - 1]).toBe('Finalizing EPUB 3 package…');
  });

  it('opf: title, creator, language, unique id, manifest (fonts, glossary, parts) and spine order', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-02T03:04:05.678Z'));
    const { z } = await run('pali+pt');
    const opf = parseXml(z['OEBPS/content.opf']!.text, 'application/xml');
    expect(opf.getElementsByTagName('dc:title')[0]!.textContent).toBe('Abhidhamma Piṭaka — Coleção Completa');
    expect(opf.getElementsByTagName('dc:creator')[0]!.textContent).toBe('Buddha; Buddhaghosa; Dhammapāla; Anuruddha; Buddhadatta; Nina van Gorkom');
    expect(opf.getElementsByTagName('dc:language')[0]!.textContent).toBe('pt');
    expect(opf.getElementsByTagName('dc:identifier')[0]!.textContent).toBe(`abhidhamma-full-${new Date('2027-01-02T03:04:05.678Z').getTime()}`);
    expect(opf.getElementsByTagName('meta')[0]!.textContent).toBe('2027-01-02T03:04:05Z');
    expect(Array.from(opf.querySelectorAll('manifest > item')).map((i) => i.getAttribute('id'))).toEqual([
      'font-reg', 'font-ita', 'nav', 'css', 'ncx', 'glossary', 'work_001_mula', 'work_001_attha', 'work_003_texto', 'work_004_mula',
    ]);
    expect(Array.from(opf.querySelectorAll('spine > itemref')).map((i) => i.getAttribute('idref'))).toEqual([
      'nav', 'work_001_mula', 'work_001_attha', 'work_003_texto', 'work_004_mula', 'glossary',
    ]);
  });

  it('content pages: group/work/part header, both back links, local TOC, concatenated chunks, glossary links', async () => {
    const { z } = await run('pali+pt');
    const page = parseXml(z['OEBPS/work_001_mula.xhtml']!.text);
    expect(page.querySelector('.breadcrumb-line')!.textContent).toBe('Abhidhamma Piṭaka (Textos Canônicos, Comentários e Subcomentários)');
    expect(page.querySelector('.part-header-box h1')!.textContent).toBe('Dhammasaṅgaṇī');
    expect(page.querySelector('.part-subtitle')!.textContent).toBe('Mūla (Texto Raiz)');
    expect(page.querySelector('title')!.textContent).toBe('Dhammasaṅgaṇī — Mūla (Texto Raiz)');
    expect(Array.from(page.querySelectorAll('a.back-to-toc')).map((a) => a.textContent)).toEqual(['↑ Ir para o Índice Geral da Coleção', '↑ Voltar ao Índice Geral da Coleção']);
    expect(Array.from(page.querySelectorAll('.local-toc a')).map((a) => a.getAttribute('href'))).toEqual(['#work_001_mula_ch1', '#work_001_mula_sub1']);
    const text = page.documentElement.textContent!;
    expect(text).toContain('second chunk'); // chunk m2 appended
    expect(z['OEBPS/work_001_mula.xhtml']!.text.indexOf('kusala dhamma')).toBeLessThan(z['OEBPS/work_001_mula.xhtml']!.text.indexOf('second chunk'));
    // Pāli not forced in pali modes => not linked; but translation words that are glossary terms are linked to glossary.xhtml
    const withGlossaryLinks = await run('pt');
    expect(withGlossaryLinks.z['OEBPS/work_001_mula.xhtml']!.text).toContain('href="glossary.xhtml#dict_');
  });

  it('commentary-group works use English-base Pāli lines; canonical works keep lang="pi"', async () => {
    const { z } = await run('pali+pt');
    expect(z['OEBPS/work_003_texto.xhtml']!.text).toContain('<span class="line pali" lang="en">Preface</span>');
    expect(z['OEBPS/work_001_mula.xhtml']!.text).toContain('<span class="line pali" lang="pi">Mula Chapter</span>');
  });

  it('nav.xhtml: short overview and full 5-level index grouped by group -> work -> part -> chapter -> subchapter, glossary entry, landmarks', async () => {
    const { z } = await run('pali+pt');
    const nav = parseXml(z['OEBPS/nav.xhtml']!.text);
    expect(nav.querySelector('.toc-header h2')!.textContent).toBe('Visão Rápida de Tratados, Obras e Comentários');
    expect(nav.querySelector('nav#toc h1')!.textContent).toBe('Índice Analítico Completo (Tratados, Obras, Comentários, Capítulos e Subcapítulos)');
    const groups = Array.from(nav.querySelectorAll('nav#toc > ol > li > a.toc-grp-label')).map((a) => [a.textContent, a.getAttribute('href')]);
    expect(groups).toEqual([
      ['Abhidhamma Piṭaka (Textos Canônicos, Comentários e Subcomentários)', 'work_001_mula.xhtml'],
      ['Comentários e Estudos Contemporâneos', 'work_003_texto.xhtml'],
      ['groupTitle_zzz_custom', 'work_004_mula.xhtml'],
      ['Glossário Pāḷi', 'glossary.xhtml'],
    ]);
    const shortWorks = Array.from(nav.querySelectorAll('ol.toc-short > li > ol > li')).map((li) => li.textContent!.replace(/\s+/g, ' ').trim());
    expect(shortWorks).toEqual([
      'Dhammasaṅgaṇī — Mūla (Texto Raiz) · Aṭṭhakathā (Comentário)',
      'The Buddhas Path — Texto Integral',
      'Z Work — Mūla (Texto Raiz)',
    ]);
    const firstWork = nav.querySelector('nav#toc > ol > li > ol > li')!;
    expect(firstWork.querySelector('a.toc-work-label')!.getAttribute('href')).toBe('work_001_mula.xhtml');
    expect(Array.from(firstWork.querySelectorAll('a.toc-part-label')).map((a) => a.getAttribute('href'))).toEqual(['work_001_mula.xhtml', 'work_001_attha.xhtml']);
    expect(Array.from(firstWork.querySelectorAll('a.toc-ch-link, a.toc-sub-link')).map((a) => a.getAttribute('href'))).toEqual(['work_001_mula.xhtml#work_001_mula_ch1', 'work_001_mula.xhtml#work_001_mula_sub1']);
    const lm = Array.from(nav.querySelectorAll('nav[hidden] a')).map((a) => [a.getAttribute('epub:type'), a.getAttribute('href'), a.textContent]);
    expect(lm).toEqual([
      ['toc', 'nav.xhtml', 'Índice'],
      ['bodymatter', 'work_001_mula.xhtml', 'Início do Corpus'],
      ['glossary', 'glossary.xhtml', 'Glossário Pāḷi'],
    ]);
  });

  it('toc.ncx: hierarchical navPoints with global sequential playOrder; glossary last; depth 5', async () => {
    const { z } = await run('pali+pt');
    const ncx = parseXml(z['OEBPS/toc.ncx']!.text, 'application/xml');
    expect(ncx.querySelector('meta[name="dtb:depth"]')!.getAttribute('content')).toBe('5');
    expect(ncx.getElementsByTagName('docTitle')[0]!.textContent).toBe('Abhidhamma Piṭaka — Coleção Completa');
    const pts = Array.from(ncx.getElementsByTagName('navPoint')).map((p) => [p.getAttribute('id'), Number(p.getAttribute('playOrder'))]);
    expect(pts.map((p) => p[1])).toEqual(pts.map((_, i) => i + 1)); // 1..N in document order
    expect(pts.map((p) => p[0])).toEqual([
      'ncx_grp_abhidhamma', 'ncx_work_dhs', 'ncx_work_001_mula', 'work_001_mula_ch1', 'work_001_mula_sub1', 'ncx_work_001_attha',
      'ncx_grp_comentarios', 'ncx_work_tbp', 'ncx_work_003_texto', 'work_003_texto_ch1',
      'ncx_grp_zzz_custom', 'ncx_work_zw', 'ncx_work_004_mula', 'work_004_mula_ch1',
      'ncx_glossary',
    ]);
  });

  it('glossary page contains only the glossary section for the language mode; term list is independent of used terms', async () => {
    const { z } = await run('pali+en+pt');
    const g = parseXml(z['OEBPS/glossary.xhtml']!.text);
    expect(g.querySelector('h2.glossary-heading')!.textContent).toBe('Glossário Pāḷi');
    expect(Array.from(g.querySelectorAll('p.glossary-entry')).map((p) => p.textContent)).toEqual([
      'kusala — (adj.) — wholesome — hábil',
      'dhamma — phenomenon — fenômeno',
      'unused — unused — não usado',
    ]);
    expect(g.querySelector('.back-to-toc')!.textContent).toBe('↑ Voltar ao Índice Geral');
  });

  it('language modes switch document language, labels and group/part titles (en, es)', async () => {
    const en = await run('en');
    const enNav = parseXml(en.z['OEBPS/nav.xhtml']!.text);
    expect(enNav.documentElement.getAttribute('lang')).toBe('en');
    expect(enNav.querySelector('.part-header-box h1')!.textContent).toBe('Abhidhamma Piṭaka — Complete Collection');
    expect(enNav.querySelector('.toc-header h2')!.textContent).toBe('Quick Overview of Treatises, Works & Commentaries');
    expect(parseXml(en.z['OEBPS/work_001_mula.xhtml']!.text).querySelector('.part-subtitle')!.textContent).toBe('Mūla (Root Text)');
    const es = await run('pali+es');
    expect(parseXml(es.z['OEBPS/nav.xhtml']!.text).querySelector('.part-header-box h1')!.textContent).toBe('Abhidhamma Piṭaka — Colección Completa');
    expect(parseXml(es.z['OEBPS/glossary.xhtml']!.text).querySelector('h2')!.textContent).toBe('Glosario Pāḷi');
    const trilingual = await run('pali+en+es');
    expect(parseXml(trilingual.z['OEBPS/glossary.xhtml']!.text).querySelector('p.glossary-entry')!.textContent).toBe('kusala — (adj.) — wholesome — hábil');
  });

  it('glossary failures degrade gracefully: HTTP error, network error and missing entries all produce an EPUB without glossary', async () => {
    for (const g of ['fail', 'throw', 'noentries'] as const) {
      const { z, items } = await run('pali+pt', { glossary: g });
      expect(items.some((i) => i.name === 'OEBPS/glossary.xhtml')).toBe(false);
      expect(z['OEBPS/content.opf']!.text).not.toContain('glossary');
      const nav = parseXml(z['OEBPS/nav.xhtml']!.text);
      expect(Array.from(nav.querySelectorAll('nav[hidden] a')).map((a) => a.getAttribute('epub:type'))).toEqual(['toc', 'bodymatter']);
      // without glossary links point to "#dict" locally only when ids exist; here no term map entries
      expect(z['OEBPS/work_001_mula.xhtml']!.text).not.toContain('glossary.xhtml');
      expect(z['OEBPS/toc.ncx']!.text).not.toContain('ncx_glossary');
    }
  });

  it('font failures: missing/throwing fonts are dropped from manifest, CSS and package (and logged on exceptions)', async () => {
    const fail = await run('pali+pt', { fonts: 'fail' });
    expect(fail.items.some((i) => i.name.includes('fonts/'))).toBe(false);
    expect(fail.z['OEBPS/style.css']!.text).not.toContain('@font-face');
    const italicFail = await run('pali+pt', { fonts: 'italicFail' });
    expect(italicFail.z['OEBPS/fonts/GentiumBookPlus-Regular.ttf']).toBeDefined();
    expect(italicFail.z['OEBPS/fonts/GentiumBookPlus-Italic.ttf']).toBeUndefined();
    expect(italicFail.z['OEBPS/style.css']!.text).toContain('GentiumBookPlus-Regular.ttf');
    expect(italicFail.z['OEBPS/style.css']!.text).not.toContain('GentiumBookPlus-Italic.ttf');
    const thrown = await run('pali+pt', { fonts: 'throw' });
    expect(thrown.items.some((i) => i.name.includes('fonts/'))).toBe(false);
    expect(console.warn).toHaveBeenCalledWith('Fonts not found', expect.objectContaining({ message: 'font net down' }));
    const italicThrown = await run('pali+pt', { fonts: 'italicThrow' });
    expect(italicThrown.z['OEBPS/fonts/GentiumBookPlus-Regular.ttf']).toBeDefined();
    expect(italicThrown.z['OEBPS/fonts/GentiumBookPlus-Italic.ttf']).toBeUndefined();
  });

  it('an empty manifest still yields a valid package: fallback TOC entry, landmark falls back to glossary or nav', async () => {
    const withG = await run('pali+pt', {}, { groups: {} });
    const nav = parseXml(withG.z['OEBPS/nav.xhtml']!.text);
    expect(aType(nav, 'bodymatter').getAttribute('href')).toBe('glossary.xhtml');
    expect(Array.from(nav.querySelectorAll('nav#toc ol li a')).map((a) => a.getAttribute('href'))).toEqual(['glossary.xhtml']);
    expect(Array.from(parseXml(withG.z['OEBPS/content.opf']!.text, 'application/xml').querySelectorAll('spine > itemref')).map((i) => i.getAttribute('idref'))).toEqual(['nav', 'glossary']);
    const bare = await run('pali+pt', { glossary: 'fail' }, { groups: {} });
    const nav2 = parseXml(bare.z['OEBPS/nav.xhtml']!.text);
    expect(aType(nav2, 'bodymatter').getAttribute('href')).toBe('nav.xhtml');
    expect(Array.from(nav2.querySelectorAll('ol.toc-short li a')).map((a) => [a.getAttribute('href'), a.textContent])).toEqual([['nav.xhtml', 'Índice']]);
    expect(Array.from(nav2.querySelectorAll('nav#toc ol li a')).map((a) => [a.getAttribute('href'), a.textContent])).toEqual([['nav.xhtml', 'Índice']]);
    const ncx = parseXml(bare.z['OEBPS/toc.ncx']!.text, 'application/xml');
    expect(ncx.getElementsByTagName('navPoint')).toHaveLength(0);
    expect(bare.items.map((i) => i.name).filter((n) => n.startsWith('OEBPS/work_'))).toEqual([]);
  });

  it('a manifest group whose works yield no content does not appear in the output', async () => {
    const { z } = await run('pali+pt', {}, { groups: { abhidhamma: [{ id: 'nothing', title: 'N', parts: { mula: { label: 'M', count: 0, files: [], toc: [] } } }] } });
    const nav = parseXml(z['OEBPS/nav.xhtml']!.text);
    expect(Array.from(nav.querySelectorAll('a.toc-grp-label')).map((a) => a.getAttribute('href'))).toEqual(['glossary.xhtml', 'glossary.xhtml']); // short + full lists: glossary only
    expect(z['OEBPS/content.opf']!.text).not.toContain('work_001');
  });

  it('parts without headings produce no chapter tree in nav, NCX or local TOC', async () => {
    const { z } = await run('pali+pt');
    const nav = parseXml(z['OEBPS/nav.xhtml']!.text);
    const attha = Array.from(nav.querySelectorAll('nav#toc a.toc-part-label')).find((a) => a.getAttribute('href') === 'work_001_attha.xhtml')!;
    expect(attha.parentElement!.querySelector('ol')).toBeNull();
    expect(z['OEBPS/work_001_attha.xhtml']!.text).not.toContain('local-toc');
    const ncx = z['OEBPS/toc.ncx']!.text;
    expect(ncx).toContain('<navPoint id="ncx_work_001_attha"');
  });
});

describe('a text file that does not load', () => {
  const manifest: any = {
    groups: { abhidhamma: [{ id: 'dhs', title: 'Dhammasaṅgaṇī', parts: { mula: { label: 'Mūla', count: 2, files: ['m1.json', 'm2.json'], toc: [] } } }] },
  };
  /** m2.json answers with `failures` first, then loads. */
  async function build(what: 'epub' | 'print', failures: Array<() => Response>) {
    const { exp } = await freshExport();
    const net = stubNetwork();
    let requests = 0;
    vi.stubGlobal('fetch', async (url: string) => {
      if (!url.endsWith('m2.json')) return net(url);
      requests++;
      return (failures[requests - 1] ?? (() => jsonResponse(WORKS['dhs/m2.json'])))();
    });
    const run = what === 'epub'
      ? exp.buildFullCorpusEpub(manifest, 'en', () => {}).then((b) => zipMap(b)['OEBPS/work_001_mula.xhtml']!.text)
      : exp.buildFullCorpusPrintHtml(manifest, 'en', () => {}, {});
    return run.then((text) => ({ text, requests, error: undefined }), (error) => ({ text: '', requests, error }));
  }
  const http500 = () => new Response('x', { status: 500 });
  const offline = () => { throw new TypeError('Failed to fetch'); };
  const cutOff = () => new Response('[{"id": 4, "pa');

  it.each(['epub', 'print'] as const)('%s: is asked for again, and the book is complete once it arrives', async (what) => {
    const { text, requests } = await build(what, [http500, offline]);
    expect(requests).toBe(3);
    expect(text).toContain('second');
  });

  it.each(['epub', 'print'] as const)('%s: after three attempts the export stops and names the place, instead of leaving a gap', async (what) => {
    const { error, requests } = await build(what, [http500, offline, cutOff]);
    expect(requests).toBe(3);
    expect(error).toMatchObject({ place: 'Dhammasaṅgaṇī — Mūla (Root Text)', message: expect.stringContaining('Could not load') });
    expect(error.cause).toBeInstanceOf(SyntaxError);
  });
});

describe('buildFullCorpusPrintHtml', () => {
  async function run(mode: LangMode, net: Parameters<typeof stubNetwork>[0] = {}, manifest: any = MANIFEST, fonts?: any, uiLang: 'pt' | 'en' | 'es' = 'en') {
    const { exp, settings } = await freshExport();
    settings.uiLang = uiLang;
    stubNetwork(net);
    const progress: string[] = [];
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const html = await exp.buildFullCorpusPrintHtml(manifest, mode, (m) => progress.push(m), fonts);
    return { html, progress, doc: new DOMParser().parseFromString(html, 'text/html') };
  }

  it('document skeleton, cover and TOC titles per language; script prints after 500ms', async () => {
    const { html, doc } = await run('pali+pt');
    expect(doc.documentElement.lang).toBe('pt');
    expect(doc.querySelector('title')!.textContent).toBe('Abhidhamma Piṭaka — Coleção Completa');
    expect(doc.querySelector('.print-cover h1')!.textContent).toBe('Abhidhamma Piṭaka — Coleção Completa');
    expect(doc.querySelector('.print-cover .subtitle')!.textContent).toBe('Textos Canônicos (Mūla), Comentários (Aṭṭhakathā), Subcomentários (Ṭīkā & Anuṭīkā), Tratados e Visuddhimagga');
    expect(doc.querySelector('.print-cover .author')!.textContent).toBe('Tipiṭaka Chaṭṭha Saṅgāyana · Buddhaghosa · Dhammapāla · Anuruddha · Buddhadatta');
    expect(doc.querySelector('nav.print-toc h1')!.textContent).toBe('Índice Geral — Tratados, Obras, Comentários, Capítulos e Subcapítulos');
    expect(html).not.toContain('<base '); // it would send the links of the contents list to the site
    expect(html).toContain('setTimeout(function() { window.print(); }, 500);');
  });

  it('body: group banners in canonical order, work banners with sequential ids, part sections in canonical part order', async () => {
    const { doc } = await run('pali+pt');
    const banners = Array.from(doc.querySelectorAll('main > div.group-banner, main > div.work-banner, main > section.part-section')).map((n) => n.id);
    expect(banners).toEqual([
      'grp_abhidhamma', 'w01_top', 'w01_mula_top', 'w01_attha_top', 'w02_top',
      'grp_comentarios', 'w03_top', 'w03_texto_top',
      'grp_zzz_custom', 'w04_top', 'w04_mula_top',
    ]);
    expect(doc.querySelector('#grp_abhidhamma h1')!.textContent).toBe('Abhidhamma Piṭaka (Textos Canônicos, Comentários e Subcomentários)');
    expect(doc.querySelector('#grp_zzz_custom h1')!.textContent).toBe('groupTitle_zzz_custom');
    expect(doc.querySelector('#w01_mula_top .part-banner h2')!.textContent).toBe('Dhammasaṅgaṇī — Mūla (Texto Raiz)');
    expect(doc.querySelector('#w01_mula_top .part-meta')!.textContent).toBe('Abhidhamma Piṭaka (Textos Canônicos, Comentários e Subcomentários)');
    expect(doc.querySelector('#w01_mula_top')!.textContent).toContain('second chunk');
    expect(doc.querySelector('#w01_mula_top h2.seg.chapter')!.id).toBe('w01_mula_ch1');
  });

  it('TOC nests group -> work -> part -> chapter -> subchapter with local anchors, and ends with the glossary entry', async () => {
    const { doc } = await run('pali+pt');
    const toc = doc.querySelector('nav.print-toc')!;
    expect(Array.from(toc.querySelectorAll('a.toc-group-title')).map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Abhidhamma Piṭaka (Textos Canônicos, Comentários e Subcomentários)', '#grp_abhidhamma'],
      ['Comentários e Estudos Contemporâneos', '#grp_comentarios'],
      ['groupTitle_zzz_custom', '#grp_zzz_custom'],
      ['Glossário Pāḷi', '#glossary_title'],
    ]);
    expect(Array.from(toc.querySelectorAll('a.toc-work-title')).map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Dhammasaṅgaṇī', '#w01_top'], ['Empty Work', '#w02_top'], ['The Buddhas Path', '#w03_top'], ['Z Work', '#w04_top'],
    ]);
    expect(Array.from(toc.querySelectorAll('a.toc-part-title')).map((a) => a.getAttribute('href'))).toEqual(['#w01_mula_top', '#w01_attha_top', '#w03_texto_top', '#w04_mula_top']);
    expect(Array.from(toc.querySelectorAll('a.toc-ch-link, a.toc-sub-link')).map((a) => a.getAttribute('href'))).toEqual(['#w01_mula_ch1', '#w01_mula_sub1', '#w03_texto_ch1', '#w04_mula_ch1']);
    // 'Empty Work' has a banner/TOC entry but no parts => no nested list
    const empty = Array.from(toc.querySelectorAll('a.toc-work-title')).find((a) => a.textContent === 'Empty Work')!;
    expect(empty.parentElement!.querySelector('ol')).toBeNull();
    // attha part has no headings => no chapter list
    const attha = Array.from(toc.querySelectorAll('a.toc-part-title')).find((a) => a.getAttribute('href') === '#w01_attha_top')!;
    expect(attha.parentElement!.querySelector('ol')).toBeNull();
  });

  it('progress: one message per work in order (even for works that produce no part)', async () => {
    const { progress } = await run('pali+pt', {}, MANIFEST, undefined, 'pt');
    expect(progress).toEqual([
      'Preparando PDF: Dhammasaṅgaṇī…', 'Preparando PDF: Empty Work…', 'Preparando PDF: The Buddhas Path…', 'Preparando PDF: Z Work…',
    ]);
  });

  it('glossary is appended after main when available; absent when the dictionary cannot be loaded', async () => {
    const { doc } = await run('pali+pt');
    expect(doc.querySelector('section.glossary-appendix')).not.toBeNull();
    expect(doc.querySelectorAll('section.glossary-appendix p.glossary-entry')).toHaveLength(3);
    for (const g of ['fail', 'throw', 'noentries'] as const) {
      const r = await run('pali+pt', { glossary: g });
      expect(r.doc.querySelector('section.glossary-appendix')).toBeNull();
      expect(r.doc.querySelector('a[href="#glossary_title"]')).toBeNull();
    }
  });

  it('glossary links use the "#dict_N" form (same document) for translation terms', async () => {
    const { doc } = await run('pt');
    const link = doc.querySelector('#w01_mula_top a[href^="#dict_"]');
    expect(link).not.toBeNull();
    expect(doc.getElementById(link!.getAttribute('href')!.slice(1))).not.toBeNull();
  });

  it('commentary group content is flagged English-base', async () => {
    const { html } = await run('pali+pt');
    expect(html).toContain('<span class="line pali" lang="en">Preface</span>');
    expect(html).toContain('<span class="line pali" lang="pi">Mula Chapter</span>');
  });

  it('uses provided embedded fonts without fetching font files', async () => {
    const log: string[] = [];
    const { exp } = await freshExport();
    stubNetwork({ log });
    const html = await exp.buildFullCorpusPrintHtml(MANIFEST, 'en', () => {}, { regDataUri: 'data:REG', itaDataUri: 'data:ITA' });
    expect(html).toContain("src: url('data:REG') format('truetype');");
    expect(html).toContain("src: url('data:ITA') format('truetype');");
    expect(log.some((u) => u.startsWith('fonts/'))).toBe(false);
  });

  it('loads and base64-embeds the TTFs when none are provided; the result is cached across builds when at least one font loaded', async () => {
    const log: string[] = [];
    const { exp } = await freshExport();
    stubNetwork({ log });
    const html = await exp.buildFullCorpusPrintHtml({ groups: {} }, 'en', () => {});
    const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
    expect(html).toContain(`src: url('data:font/ttf;base64,${b64(TTF)}') format('truetype');`);
    expect(html).toContain(`src: url('data:font/ttf;base64,${b64(TTF_ITA)}') format('truetype');`);
    const fontFetches = () => log.filter((u) => u.startsWith('fonts/')).length;
    expect(fontFetches()).toBe(2);
    await exp.buildFullCorpusPrintHtml({ groups: {} }, 'en', () => {});
    expect(fontFetches()).toBe(2);
  });

  it('base64 conversion handles fonts larger than the 32 KiB chunk size', async () => {
    const big = new Uint8Array(0x8000 * 2 + 123);
    big[0] = 0;
    big[1] = 1;
    for (let i = 2; i < big.length; i++) big[i] = (i * 31) & 255;
    const { exp } = await freshExport();
    vi.stubGlobal('fetch', vi.fn(async (u: any) => (String(u).includes('Regular') ? new Response(big) : String(u).includes('Italic') ? new Response(TTF_ITA) : jsonResponse({ entries: [] }))));
    const html = await exp.buildFullCorpusPrintHtml({ groups: {} }, 'en', () => {});
    const m = html.match(/url\('data:font\/ttf;base64,([^']+)'\) format\('truetype'\);\n  font-weight: normal;\n  font-style: normal;/)!;
    const back = Uint8Array.from(atob(m[1]!), (c) => c.charCodeAt(0));
    expect(back.length).toBe(big.length);
    expect(Array.from(back.slice(0, 40))).toEqual(Array.from(big.slice(0, 40)));
    expect(Array.from(back.slice(-40))).toEqual(Array.from(big.slice(-40)));
  });

  it('font loading edge cases: bad magic, empty body, HTTP errors, no arrayBuffer, exceptions (warn) -> falls back to URLs, nothing cached', async () => {
    const mk = (reg: any, ita: any) =>
      vi.fn(async (u: any) => {
        const s = String(u);
        if (s.includes('Regular')) return typeof reg === 'function' ? reg() : reg;
        if (s.includes('Italic')) return typeof ita === 'function' ? ita() : ita;
        return jsonResponse({ entries: [] });
      });
    const urlFor = (html: string, which: 'Regular' | 'Italic') => html.match(new RegExp(`src: url\\('([^']*)'\\) format\\('truetype'\\);\\n  font-weight: normal;\\n  font-style: ${which === 'Regular' ? 'normal' : 'italic'}`))![1]!;
    const base = `${location.origin}/fonts/`;

    // wrong magic bytes on both
    let { exp } = await freshExport();
    let f = mk(new Response(new Uint8Array([1, 2, 3, 4])), new Response(new Uint8Array([0, 2, 3])));
    vi.stubGlobal('fetch', f);
    let html = await exp.buildFullCorpusPrintHtml({ groups: {} }, 'en', () => {});
    expect(urlFor(html, 'Regular')).toBe(base + 'GentiumBookPlus-Regular.ttf');
    expect(urlFor(html, 'Italic')).toBe(base + 'GentiumBookPlus-Italic.ttf');
    // not cached: next build fetches again
    const before = f.mock.calls.length;
    await exp.buildFullCorpusPrintHtml({ groups: {} }, 'en', () => {});
    expect(f.mock.calls.length).toBeGreaterThan(before);

    // empty body / non-ok / missing arrayBuffer
    ({ exp } = await freshExport());
    vi.stubGlobal('fetch', mk(new Response(new Uint8Array()), new Response('x', { status: 404 })));
    html = await exp.buildFullCorpusPrintHtml({ groups: {} }, 'en', () => {});
    expect(urlFor(html, 'Regular')).toBe(base + 'GentiumBookPlus-Regular.ttf');
    expect(urlFor(html, 'Italic')).toBe(base + 'GentiumBookPlus-Italic.ttf');
    ({ exp } = await freshExport());
    vi.stubGlobal('fetch', mk({ ok: true, json: async () => ({ entries: [] }) }, { ok: true }));
    html = await exp.buildFullCorpusPrintHtml({ groups: {} }, 'en', () => {});
    expect(urlFor(html, 'Regular')).toBe(base + 'GentiumBookPlus-Regular.ttf');
    ({ exp } = await freshExport());
    vi.stubGlobal('fetch', mk(new Response(TTF), { ok: false, status: 404 }));
    html = await exp.buildFullCorpusPrintHtml({ groups: {} }, 'en', () => {});
    expect(urlFor(html, 'Regular')).toMatch(/^data:font\/ttf;base64,/);
    expect(urlFor(html, 'Italic')).toBe(base + 'GentiumBookPlus-Italic.ttf');

    // only italic valid
    ({ exp } = await freshExport());
    vi.stubGlobal('fetch', mk(new Response(new Uint8Array([9, 9])), new Response(TTF_ITA)));
    html = await exp.buildFullCorpusPrintHtml({ groups: {} }, 'en', () => {});
    expect(urlFor(html, 'Regular')).toBe(base + 'GentiumBookPlus-Regular.ttf');
    expect(urlFor(html, 'Italic')).toMatch(/^data:font\/ttf;base64,/);

    // exception while reading -> warn + fallback
    ({ exp } = await freshExport());
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('fetch', mk(() => { throw new Error('boom'); }, new Response(TTF_ITA)));
    html = await exp.buildFullCorpusPrintHtml({ groups: {} }, 'en', () => {});
    expect(warn).toHaveBeenCalledWith('Could not embed print fonts as base64:', expect.objectContaining({ message: 'boom' }));
    expect(urlFor(html, 'Regular')).toBe(base + 'GentiumBookPlus-Regular.ttf');
    expect(urlFor(html, 'Italic')).toBe(base + 'GentiumBookPlus-Italic.ttf');
  });

  it('the glossary is fetched once per module and reused; a failed load is retried next time', async () => {
    const log: string[] = [];
    const { exp } = await freshExport();
    stubNetwork({ log });
    await exp.buildFullCorpusPrintHtml({ groups: {} }, 'en', () => {}, {});
    await exp.buildFullCorpusPrintHtml({ groups: {} }, 'en', () => {}, {});
    expect(log.filter((u) => u === 'data/dictionary/common_pali.json')).toHaveLength(1);
    const log2: string[] = [];
    const again = await freshExport();
    stubNetwork({ log: log2, glossary: 'fail' });
    await again.exp.buildFullCorpusPrintHtml({ groups: {} }, 'en', () => {}, {});
    await again.exp.buildFullCorpusPrintHtml({ groups: {} }, 'en', () => {}, {});
    expect(log2.filter((u) => u === 'data/dictionary/common_pali.json')).toHaveLength(2);
  });

  it('works whose parts are not objects are skipped without affecting the numbering of later works', async () => {
    const m: any = { groups: { abhidhamma: [{ id: 'dhs', title: 'A', parts: { mula: undefined } }, { id: 'dhs', title: 'B', parts: { mula: { label: 'M', count: 1, files: ['m1.json'], toc: [] } } }] } };
    const { doc } = await run('pali+pt', {}, m);
    expect(Array.from(doc.querySelectorAll('main > div.work-banner')).map((d) => d.id)).toEqual(['w01_top', 'w02_top']);
    expect(Array.from(doc.querySelectorAll('main > section.part-section')).map((d) => d.id)).toEqual(['w02_mula_top']);
  });
});

describe('canonical ordering in the full-corpus EPUB', () => {
  it('orders groups abhidhamma, outros, visuddhimagga, comentarios and parts mula, nidanakatha, attha, tika, anutika, texto regardless of manifest key order', async () => {
    const { exp } = await freshExport();
    const part = (label: string) => ({ label, count: 1, files: ['x.json'], toc: [] });
    const manifest: any = {
      groups: {
        comentarios: [{ id: 'g4', title: 'G4', parts: { texto: part('T') } }],
        visuddhimagga: [{ id: 'g3', title: 'G3', parts: { texto: part('T') } }],
        outros: [{ id: 'g2', title: 'G2', parts: { texto: part('T') } }],
        abhidhamma: [
          {
            id: 'g1',
            title: 'G1',
            parts: { texto: part('T'), anutika: part('AT'), tika: part('TK'), attha: part('A'), nidanakatha: part('N'), mula: part('M') },
          },
        ],
      },
    };
    vi.stubGlobal('fetch', vi.fn(async (u: any) => {
      const s = String(u);
      if (s.startsWith('data/works/')) return jsonResponse([{ id: 1, rend: 'bodytext', pali: 'p', en: 'e' }]);
      return new Response('x', { status: 404 });
    }));
    const progress: string[] = [];
    const z = zipMap(await exp.buildFullCorpusEpub(manifest, 'en', (m) => progress.push(m)));
    const pages = Object.keys(z).filter((n) => n.startsWith('OEBPS/work_'));
    expect(pages).toEqual([
      'OEBPS/work_001_mula.xhtml', 'OEBPS/work_001_nidanakatha.xhtml', 'OEBPS/work_001_attha.xhtml', 'OEBPS/work_001_tika.xhtml', 'OEBPS/work_001_anutika.xhtml', 'OEBPS/work_001_texto.xhtml',
      'OEBPS/work_002_texto.xhtml', 'OEBPS/work_003_texto.xhtml', 'OEBPS/work_004_texto.xhtml',
    ]);
    expect(progress.filter((m) => m.startsWith('Processing')).map((m) => m)).toEqual(['Processing: G1…', 'Processing: G2…', 'Processing: G3…', 'Processing: G4…']);
  });
});
