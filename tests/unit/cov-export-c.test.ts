import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { t } from '../../src/i18n.js';
import type { Manifest, Segment } from '../../src/types.js';
import { freshExport, jsonResponse, parseXml, TTF, TTF_ITA, unzip, zipMap } from './cov-export-helpers.js';

// ── fixtures ────────────────────────────────────────────────────────────────
const seg = (id: number, rend: string, pali: string, en = '', pt = '', es = ''): Segment => ({ id, rend, pali, en, pt, es }) as Segment;

const FILES: Record<string, Segment[]> = {
  'w1/a.json': [seg(1, 'chapter', 'Ch Alpha', 'Alpha', 'Alfa'), seg(2, 'bodytext', 'kusala alpha', 'alpha text', 'texto alfa'), seg(3, 'chapter', 'Ch Beta', 'Beta', 'Beta')],
  'w1/b.json': [seg(4, 'bodytext', 'beta words', 'beta text', 'texto beta'), seg(5, 'chapter', 'Ch Gamma', 'Gamma', 'Gama'), seg(6, 'bodytext', 'gamma words', 'gamma text', 'texto gama')],
  'w1/c.json': [seg(1, 'bodytext', 'attha body', 'attha text', 'texto attha')],
  'cm/t.json': [seg(1, 'chapter', 'Comm title', 'Comm title EN', 'Título Com'), seg(2, 'bodytext', 'body of commentary', 'commentary text', 'texto com')],
  'cm2/t.json': [seg(1, 'bodytext', 'english only', 'english only', 'texto')],
  'sym.x/s.json': [seg(1, 'bodytext', 'p', 'e', 'x')],
};

const TOC_W1_MULA = [
  { id: 1, rend: 'chapter', text: 'Alpha chapter' },
  { id: 2, rend: 'subhead', text: 'ignored sub' },
  { id: 3, rend: 'chapter', text: 'Beta chapter '.repeat(10) },
  { id: 5, rend: 'chapter', text: 'Gamma chapter' },
];

const MANIFEST: Manifest = {
  groups: {
    comentarios: [
      { id: 'cm', title: 'Comm ES', author: 'A. Author', languages: ['pt', 'es'], parts: { texto: { label: 'Texto', count: 1, files: ['t.json'], toc: [{ id: 1, rend: 'chapter', text: 'Comm title' }] } } },
      { id: 'cm2', title: 'Comm PT', languages: ['pt'], parts: { texto: { label: 'Texto', count: 1, files: ['t.json'], toc: [] } } },
    ],
    abhidhamma: [
      {
        id: 'w1',
        title: 'Work One',
        parts: {
          attha: { label: 'Aṭṭhakathā', count: 1, files: ['c.json'], toc: [] },
          mula: { label: 'Mūla', count: 2, files: ['a.json', 'b.json'], toc: TOC_W1_MULA },
          mystery: { label: 'Mystery Part', count: 0, files: [], toc: undefined as any },
          ghost: undefined as any,
        },
      },
      { id: 'sym.x', title: '***', parts: { mula: { label: 'M', count: 1, files: ['s.json'], toc: [] }, attha: { label: 'A', count: 1, files: ['s.json'], toc: [] } } },
    ],
  },
};

const BROKEN = { id: 'bad', title: 'Broken', parts: { mula: { label: 'M', count: 1, files: ['nope.json'], toc: [] } } };
const WITH_BROKEN: Manifest = { groups: { ...MANIFEST.groups, abhidhamma: [...MANIFEST.groups.abhidhamma!, BROKEN] } };

const GLOSSARY = { entries: [{ h: 'kusala', en: 'wholesome', pt: 'hábil', es: 'hábil' }, { h: 'zzz', en: 'never used', pt: 'nunca' }] };

function blobBytes(b: Blob): Promise<Uint8Array> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(new Uint8Array(r.result as ArrayBuffer));
    r.onerror = () => rej(r.error);
    r.readAsArrayBuffer(b);
  });
}

interface Harness {
  exp: Awaited<ReturnType<typeof freshExport>>['exp'];
  settings: Awaited<ReturnType<typeof freshExport>>['settings'];
  container: HTMLElement;
  $: (id: string) => HTMLElement;
  status: () => string;
  fetchLog: Array<{ url: string; status: string; pdfDisabled: boolean; epubDisabled: boolean }>;
  blobs: Blob[];
  urls: string[];
  timers: Array<{ delay: number; cb: () => void }>;
  open: ReturnType<typeof vi.spyOn>;
  alertSpy: ReturnType<typeof vi.spyOn>;
  clicks: Array<{ href: string; download: string; attached: boolean }>;
  atCall: { open?: { status: string; pdfDisabled: boolean }; blob?: { status: string; pdfDisabled: boolean; epubDisabled: boolean } };
  pdf: HTMLButtonElement;
  epub: HTMLButtonElement;
  sel: (id: string) => HTMLSelectElement;
  waitIdle: () => Promise<void>;
}

async function setup(opts: { currentId?: string | null; fonts?: 'ok' | 'throw' | 'italic404' | 'reg404'; glossary?: boolean; entries?: any[]; uiLang?: 'pt' | 'en' | 'es'; commentaryMode?: any; translationLang?: 'pt' | 'en' | 'es'; popup?: boolean; manifest?: Manifest } = {}): Promise<Harness> {
  document.body.innerHTML = '<div id="c"></div>';
  const { exp, settings } = await freshExport();
  settings.uiLang = opts.uiLang ?? 'en';
  if (opts.commentaryMode) settings.commentaryMode = opts.commentaryMode;
  if (opts.translationLang) settings.translationLang = opts.translationLang;
  const container = document.getElementById('c')!;
  const h = {} as Harness;
  const status = () => (container.lastElementChild as HTMLElement).textContent ?? '';
  const pdfOf = () => document.getElementById('export-btn-pdf') as HTMLButtonElement | null;
  const epubOf = () => document.getElementById('export-btn-epub') as HTMLButtonElement | null;
  h.fetchLog = [];
  vi.stubGlobal('fetch', vi.fn(async (url: any) => {
    const u = String(url);
    h.fetchLog.push({ url: u, status: status(), pdfDisabled: !!pdfOf()?.disabled, epubDisabled: !!epubOf()?.disabled });
    if (u === 'data/dictionary/common_pali.json') return opts.glossary === false ? new Response('x', { status: 500 }) : jsonResponse(opts.entries ? { entries: opts.entries } : GLOSSARY);
    if (u === 'fonts/GentiumBookPlus-Regular.ttf') {
      if (opts.fonts === 'throw') throw new Error('font failure');
      if (opts.fonts === 'reg404') return new Response('x', { status: 404 });
      return new Response(TTF);
    }
    if (u === 'fonts/GentiumBookPlus-Italic.ttf') return opts.fonts === 'italic404' ? new Response('x', { status: 404 }) : new Response(TTF_ITA);
    const m = u.match(/^data\/works\/([^/]+)\/(.+)$/);
    if (m && FILES[`${m[1]}/${m[2]}`]) return jsonResponse(FILES[`${m[1]}/${m[2]}`]);
    return new Response('missing', { status: 404 });
  }));
  h.blobs = [];
  h.urls = [];
  h.atCall = {};
  vi.stubGlobal('URL', Object.assign(URL, {}));
  vi.spyOn(URL, 'createObjectURL').mockImplementation((b: any) => {
    h.blobs.push(b);
    const u = `blob:test/${h.blobs.length}`;
    h.urls.push(u);
    h.atCall.blob = { status: status(), pdfDisabled: pdfOf()!.disabled, epubDisabled: epubOf()!.disabled };
    return u;
  });
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  (h as any).revoke = revoke;
  h.timers = [];
  const realSetTimeout = globalThis.setTimeout;
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((cb: any, delay?: number, ...rest: any[]) => {
    if ((delay ?? 0) >= 10_000) {
      h.timers.push({ delay: delay!, cb });
      return 0 as any;
    }
    return realSetTimeout(cb, delay, ...rest);
  }) as any);
  h.open = vi.spyOn(window, 'open').mockImplementation((() => {
    h.atCall.open = { status: status(), pdfDisabled: pdfOf()!.disabled };
    return opts.popup === false ? null : ({} as Window);
  }) as any);
  h.alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
  h.clicks = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    h.clicks.push({ href: this.getAttribute('href')!, download: this.download, attached: document.body.contains(this) });
  });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});

  exp.initExportPanel(opts.manifest ?? MANIFEST, container, () => (opts.currentId === undefined ? null : opts.currentId));
  h.exp = exp;
  h.settings = settings;
  h.container = container;
  h.$ = (id) => document.getElementById(id) as HTMLElement;
  h.sel = (id) => document.getElementById(id) as HTMLSelectElement;
  h.status = status;
  h.pdf = pdfOf()!;
  h.epub = epubOf()!;
  h.waitIdle = async () => {
    await vi.waitFor(() => {
      expect(h.pdf.disabled).toBe(false);
      expect(h.epub.disabled).toBe(false);
      expect(status()).not.toBe(t('exportBuilding', settings.uiLang));
    });
  };
  return h;
}

const pickWork = (h: Harness, id: string) => {
  h.sel('export-work').value = id;
  h.sel('export-work').dispatchEvent(new Event('change'));
};
const optionValues = (s: HTMLSelectElement) => Array.from(s.options).map((o) => o.value);
const checked = (h: Harness) => Array.from(h.$('export-parts').querySelectorAll<HTMLInputElement>('input')).map((i) => [i.value, i.checked]);
const toggle = (h: Harness, key: string, on: boolean) => {
  const cb = Array.from(h.$('export-parts').querySelectorAll<HTMLInputElement>('input')).find((i) => i.value === key)!;
  cb.checked = on;
  cb.dispatchEvent(new Event('change'));
};

beforeEach(() => {
  document.body.innerHTML = '';
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ─────────────────────────────────────────────────────────────────────────────
describe('initExportPanel: structure and selectors', () => {
  it('renders labels, work selector (all works + separator + "group: title" in canonical group order), parts container, language selector, buttons and status line', async () => {
    const h = await setup();
    const kids = Array.from(h.container.children) as HTMLElement[];
    expect(kids.map((k) => k.tagName + (k.id ? '#' + k.id : ''))).toEqual([
      'LABEL', 'SELECT#export-work', 'DIV#export-parts-title', 'DIV#export-parts', 'DIV#export-chapters', 'LABEL', 'SELECT#export-lang', 'BUTTON#export-btn-pdf', 'BUTTON#export-btn-epub', 'DIV',
    ]);
    expect(kids[0]!.textContent).toBe(t('exportWork', 'en'));
    expect(kids[2]!.textContent).toBe(t('exportPart', 'en'));
    expect(kids[5]!.textContent).toBe(t('exportLang', 'en'));
    // every control has a name, and progress is announced
    expect(h.container.querySelectorAll('select')).toHaveLength(4);
    for (const s of h.container.querySelectorAll('select')) expect(s.labels, s.id).toHaveLength(1);
    expect(h.$('export-parts').getAttribute('role')).toBe('group');
    expect(h.$(h.$('export-parts').getAttribute('aria-labelledby')!).textContent).toBe(t('exportPart', 'en'));
    expect(kids.at(-1)!.getAttribute('role')).toBe('status');
    const opts = Array.from(h.sel('export-work').options);
    expect(opts.map((o) => o.value)).toEqual(['all_works', '────────────────────', 'w1', 'sym.x', 'cm', 'cm2']);
    expect(opts[0]!.textContent).toBe('📚 ' + t('exportAllWorks', 'en'));
    expect(opts[1]!.disabled).toBe(true);
    expect(opts.slice(2).map((o) => o.textContent)).toEqual([
      `${t('groupTitle_abhidhamma', 'en')}: Work One`,
      `${t('groupTitle_abhidhamma', 'en')}: ***`,
      `${t('groupTitle_comentarios', 'en')}: Comm ES`,
      `${t('groupTitle_comentarios', 'en')}: Comm PT`,
    ]);
    expect(h.pdf.textContent).toBe(t('exportPdf', 'en'));
    expect(h.epub.textContent).toBe(t('exportEpub', 'en'));
    expect(h.pdf.className).toBe('export-btn');
    expect(h.epub.style.background).toBe('var(--translation-bar)');
    expect(h.status()).toBe('');
    // initial state is "all works": parts and chapter blocks hidden, no parts rendered
    expect(h.sel('export-work').value).toBe('all_works');
    expect(h.$('export-parts').style.display).toBe('none');
    expect(h.$('export-chapters').style.display).toBe('none');
    expect(h.pdf.style.display).toBe('');
  });

  it('labels follow the UI language (pt)', async () => {
    const h = await setup({ uiLang: 'pt' });
    expect(h.container.firstElementChild!.textContent).toBe(t('exportWork', 'pt'));
    expect(h.pdf.textContent).toBe('Exportar PDF');
    expect(h.sel('export-work').options[0]!.textContent).toBe('📚 ' + t('exportAllWorks', 'pt'));
  });

  it('language selector for the all-works / canonical case lists eight modes in order with localized labels, starting with Pāli and the reading language', async () => {
    const h = await setup();
    const l = h.sel('export-lang');
    expect(optionValues(l)).toEqual(['en', 'pali+en', 'pali+en+pt', 'pt', 'pali+pt', 'es', 'pali+es', 'pali+en+es']);
    expect(Array.from(l.options).map((o) => o.textContent)).toEqual([
      'English only', 'Pāli + English', 'Pāli + English + Portuguese', 'Portuguese only', 'Pāli + Portuguese', 'Spanish only', 'Pāli + Spanish', 'Pāli + English + Spanish',
    ]);
    expect(l.value).toBe('pali+en');
    expect((await setup({ translationLang: 'es' })).sel('export-lang').value).toBe('pali+es');
  });

  it('preselects the current work when the callback returns a known id, otherwise stays on all works', async () => {
    const known = await setup({ currentId: 'w1' });
    expect(known.sel('export-work').value).toBe('w1');
    expect(known.$('export-parts').style.display).toBe('');
    expect(known.$('export-parts').querySelectorAll('input')).toHaveLength(4);
    const unknown = await setup({ currentId: 'zzz' });
    expect(unknown.sel('export-work').value).toBe('all_works');
    expect(unknown.$('export-parts').querySelectorAll('input')).toHaveLength(0);
  });

  it('part checkboxes: canonical order first (mula, attha) then others alphabetically, all checked, labelled via i18n with key fallback; undefined parts are still listed', async () => {
    const h = await setup({ currentId: 'w1' });
    expect(checked(h)).toEqual([['mula', true], ['attha', true], ['ghost', true], ['mystery', true]]);
    const labels = Array.from(h.$('export-parts').querySelectorAll('label')).map((l) => l.textContent);
    expect(labels).toEqual([t('part_mula', 'en'), t('part_attha', 'en'), 'part_ghost', 'part_mystery']);
  });
});

describe('initExportPanel: chapter range controls', () => {
  it('shown only for exactly one selected part that has chapters; options are "All" + chapter texts cut to 60 chars; "to" defaults to the last chapter', async () => {
    const h = await setup({ currentId: 'w1' });
    // 4 parts selected => hidden
    expect(h.$('export-chapters').style.display).toBe('none');
    toggle(h, 'attha', false);
    toggle(h, 'ghost', false);
    expect(h.$('export-chapters').style.display).toBe('none');
    toggle(h, 'mystery', false);
    expect(h.$('export-chapters').style.display).toBe('block');
    const from = h.sel('export-from');
    const to = h.sel('export-to');
    expect(optionValues(from)).toEqual(['', '0', '1', '2']);
    expect(Array.from(from.options).map((o) => o.textContent)).toEqual([t('exportAllChapters', 'en'), 'Alpha chapter', ('Beta chapter '.repeat(10)).slice(0, 60), 'Gamma chapter']);
    expect(from.value).toBe('');
    expect(to.selectedIndex).toBe(3);
    expect(to.value).toBe('2');
    expect(h.$('export-chapters').querySelectorAll('label')[0]!.textContent).toBe(t('exportChaptersFrom', 'en'));
    expect(h.$('export-chapters').querySelectorAll('label')[1]!.textContent).toBe(t('exportChaptersTo', 'en'));
    // a second part selected => hidden again; none selected => hidden
    toggle(h, 'attha', true);
    expect(h.$('export-chapters').style.display).toBe('none');
    toggle(h, 'attha', false);
    toggle(h, 'mula', false);
    expect(h.$('export-chapters').style.display).toBe('none');
  });

  it('a single part without chapters (empty toc, or toc missing) keeps the range hidden', async () => {
    const h = await setup({ currentId: 'w1' });
    toggle(h, 'mula', false);
    toggle(h, 'ghost', false);
    toggle(h, 'mystery', false);
    expect(checked(h).filter(([, c]) => c)).toEqual([['attha', true]]);
    expect(h.$('export-chapters').style.display).toBe('none');
    toggle(h, 'attha', false);
    toggle(h, 'mystery', true); // toc undefined
    expect(h.$('export-chapters').style.display).toBe('none');
  });

  it('switching to all works hides parts/chapters again; switching works re-renders the parts', async () => {
    const h = await setup({ currentId: 'w1' });
    toggle(h, 'attha', false);
    toggle(h, 'ghost', false);
    toggle(h, 'mystery', false);
    expect(h.$('export-chapters').style.display).toBe('block');
    pickWork(h, 'all_works');
    expect(h.$('export-parts').style.display).toBe('none');
    expect(h.$('export-chapters').style.display).toBe('none');
    pickWork(h, 'sym.x');
    expect(h.$('export-parts').style.display).toBe('');
    expect(checked(h)).toEqual([['mula', true], ['attha', true]]);
    // picking an id that matches no work entry (the separator) renders nothing new
    pickWork(h, '────────────────────');
    expect(checked(h)).toEqual([['mula', true], ['attha', true]]);
  });
});

describe('initExportPanel: language option refresh', () => {
  it('commentary works: trilingual set when Spanish is available, bilingual otherwise, localized labels', async () => {
    const h = await setup({ uiLang: 'es' });
    pickWork(h, 'cm');
    expect(optionValues(h.sel('export-lang'))).toEqual(['en', 'pali+pt', 'pali+es', 'pt', 'es']);
    expect(Array.from(h.sel('export-lang').options).map((o) => o.textContent)).toEqual([
      'Inglés (Original formateado)', 'Bilingüe: Inglés – Portugués', 'Bilingüe: Inglés – Español', 'Portugués (Monolingüe)', 'Español (Monolingüe)',
    ]);
    pickWork(h, 'cm2');
    expect(optionValues(h.sel('export-lang'))).toEqual(['en', 'pali+pt', 'pt']);
    pickWork(h, 'w1');
    expect(optionValues(h.sel('export-lang')).length).toBe(8);
  });

  it.each([
    ['en', 'cm', 'en'],
    ['en+es', 'cm', 'pali+es'],
    ['en+es', 'cm2', 'pali+pt'],
    ['es', 'cm', 'es'],
    ['es', 'cm2', 'pali+pt'],
    ['pt', 'cm', 'pt'],
    ['pt', 'cm2', 'pt'],
    ['en+pt', 'cm', 'pali+pt'],
    ['bogus', 'cm', 'pali+pt'],
  ])('reader commentaryMode %s on %s maps to export mode %s', async (mode, work, expected) => {
    const h = await setup({ commentaryMode: mode });
    h.sel('export-lang').value = 'pali+en'; // not offered for commentaries, so the reader mode decides
    pickWork(h, work);
    expect(h.sel('export-lang').value).toBe(expected);
  });

  it('keeps the previous selection when still available (commentary and canonical), otherwise re-maps', async () => {
    const h = await setup({ commentaryMode: 'en' });
    h.sel('export-lang').value = 'pt';
    pickWork(h, 'cm'); // pt exists in commentary options -> kept (mapping says 'en')
    expect(h.sel('export-lang').value).toBe('pt');
    pickWork(h, 'cm2');
    expect(h.sel('export-lang').value).toBe('pt');
    h.sel('export-lang').value = 'pali+pt';
    pickWork(h, 'w1'); // canonical: previous kept
    expect(h.sel('export-lang').value).toBe('pali+pt');
    h.sel('export-lang').value = 'pali+en';
    pickWork(h, 'cm'); // not offered for commentaries -> mapped from reader mode
    expect(h.sel('export-lang').value).toBe('en');
    h.sel('export-lang').value = 'es';
    pickWork(h, 'cm2'); // es not offered here -> mapping ('en') wins
    expect(h.sel('export-lang').value).toBe('en');
    h.settings.commentaryMode = 'en+pt' as any;
    pickWork(h, 'w1');
    h.sel('export-lang').value = 'pali+en+es';
    pickWork(h, 'cm2');
    expect(h.sel('export-lang').value).toBe('pali+pt');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('initExportPanel: export of the full corpus', () => {
  it('EPUB: disables buttons and reports progress, downloads "<localized name>.epub" via a hidden anchor, then clears the status and re-enables', async () => {
    const h = await setup();
    h.sel('export-lang').value = 'pali+pt';
    h.epub.click();
    await vi.waitFor(() => expect(h.blobs.length).toBe(1));
    expect(h.atCall.blob).toEqual({ status: 'Finalizing EPUB 3 package…', pdfDisabled: true, epubDisabled: true });
    await h.waitIdle();
    expect(h.status()).toBe('');
    expect(h.blobs[0]!.type).toBe('application/epub+zip');
    const files = unzip(await blobBytes(h.blobs[0]!)).map((i) => i.name);
    expect(files[0]).toBe('mimetype');
    expect(files).toContain('OEBPS/work_001_mula.xhtml');
    expect(h.clicks).toEqual([{ href: h.urls[0]!, download: 'Abhidhamma_Colecao_Completa.epub', attached: true }]);
    expect(document.querySelectorAll('a[download]')).toHaveLength(0);
    expect(h.timers.map((x) => x.delay)).toEqual([60_000]);
    expect((h as any).revoke).not.toHaveBeenCalled();
    h.timers[0]!.cb();
    expect((h as any).revoke).toHaveBeenCalledWith(h.urls[0]);
    // progress was shown while building: the font fetch happened while buttons were disabled and the status said "embedding"
    const fontFetch = h.fetchLog.find((f) => f.url === 'fonts/GentiumBookPlus-Regular.ttf')!;
    expect(fontFetch).toMatchObject({ status: t('exportEmbeddingFont', 'en'), pdfDisabled: true, epubDisabled: true });
  });

  it('EPUB file name follows the document language of the chosen export mode', async () => {
    const h = await setup();
    h.sel('export-lang').value = 'pali+es';
    h.epub.click();
    await vi.waitFor(() => expect(h.clicks).toHaveLength(1));
    expect(h.clicks[0]!.download).toBe(t('exportFullFilename', 'es') + '.epub');
  });

  it('EPUB file name for English export mode', async () => {
    const h2 = await setup();
    h2.sel('export-lang').value = 'en';
    h2.epub.click();
    await vi.waitFor(() => expect(h2.clicks).toHaveLength(1));
    expect(h2.clicks[0]!.download).toBe(t('exportFullFilename', 'en') + '.epub');
  });

  it('PDF: opens the generated print document in a new window and schedules the object URL revocation', async () => {
    const h = await setup();
    h.sel('export-lang').value = 'pali+pt';
    h.pdf.click();
    await vi.waitFor(() => expect(h.open).toHaveBeenCalled());
    expect(h.open).toHaveBeenCalledWith(h.urls[0], '_blank');
    expect(h.atCall.open).toEqual({ status: 'Preparing PDF: Comm PT…', pdfDisabled: true });
    await h.waitIdle();
    expect(h.status()).toBe('');
    expect(h.blobs[0]!.type).toBe('text/html;charset=utf-8');
    const html = new TextDecoder().decode(await blobBytes(h.blobs[0]!));
    expect(html).toContain('<title>Abhidhamma Piṭaka — Coleção Completa</title>');
    expect(html).toContain('id="w01_mula_top"');
    expect(h.timers.map((x) => x.delay)).toEqual([120_000]);
    h.timers[0]!.cb();
    expect((h as any).revoke).toHaveBeenCalledWith(h.urls[0]);
    expect(h.alertSpy).not.toHaveBeenCalled();
    expect(h.clicks).toHaveLength(0);
  });

  it('PDF with popups blocked: falls back to downloading "<slug>.html", alerts the user, revokes after 10 s', async () => {
    const h = await setup({ popup: false });
    h.sel('export-lang').value = 'pali+pt';
    h.pdf.click();
    await vi.waitFor(() => expect(h.alertSpy).toHaveBeenCalled());
    expect(h.clicks).toEqual([{ href: h.urls[0]!, download: 'abhidhamma_colecao_completa.html', attached: true }]);
    expect(h.alertSpy).toHaveBeenCalledWith(t('exportPopupBlocked', 'en'));
    expect(h.timers.map((x) => x.delay)).toEqual([10_000]);
    h.timers[0]!.cb();
    expect((h as any).revoke).toHaveBeenCalledWith(h.urls[0]);
    await h.waitIdle();
    expect(h.status()).toBe('');
  });

  it('failure while building: status shows the localized error, error is logged, buttons re-enabled', async () => {
    const h = await setup();
    (URL.createObjectURL as any).mockImplementation(() => {
      throw new Error('blob failure');
    });
    h.epub.click();
    await vi.waitFor(() => expect(h.status()).toBe(t('exportFailed', 'en')));
    expect(console.error).toHaveBeenCalledWith('[export] full corpus export failed', expect.objectContaining({ message: 'blob failure' }));
    expect(h.pdf.disabled).toBe(false);
    expect(h.epub.disabled).toBe(false);
  });

  it('with no usable language option it falls back to "pali+pt" (and to the first option when the select value is empty)', async () => {
    const h = await setup();
    h.sel('export-lang').innerHTML = '';
    h.epub.click();
    await vi.waitFor(() => expect(h.clicks).toHaveLength(1));
    expect(h.clicks[0]!.download).toBe('Abhidhamma_Colecao_Completa.epub');
  });

  it('an empty select value falls back to the first option', async () => {
    const h2 = await setup();
    h2.sel('export-lang').selectedIndex = -1;
    expect(h2.sel('export-lang').value).toBe('');
    h2.epub.click();
    await vi.waitFor(() => expect(h2.clicks).toHaveLength(1));
    expect(h2.clicks[0]!.download).toBe('Abhidhamma_Complete_Collection.epub');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('initExportPanel: export of a single work', () => {
  it('does nothing when the selected option is not a work', async () => {
    const h = await setup();
    h.sel('export-work').value = '────────────────────';
    h.epub.click();
    h.pdf.click();
    await new Promise((r) => setTimeout(r, 20));
    expect(h.status()).toBe('');
    expect(h.fetchLog).toEqual([]);
    expect(h.blobs).toEqual([]);
  });

  it('requires at least one part', async () => {
    const h = await setup({ currentId: 'w1' });
    for (const k of ['mula', 'attha', 'ghost', 'mystery']) toggle(h, k, false);
    h.epub.click();
    await vi.waitFor(() => expect(h.status()).toBe(t('exportSelectPart', 'en')));
    expect(h.fetchLog).toEqual([]);
    expect(h.epub.disabled).toBe(false);
    h.pdf.click();
    expect(h.status()).toBe(t('exportSelectPart', 'en'));
  });

  it('EPUB with several parts: one XHTML per part in canonical order, only glossary terms used in the selection, links to glossary.xhtml, file named after the work id', async () => {
    const h = await setup({ currentId: 'w1' });
    toggle(h, 'ghost', false);
    toggle(h, 'mystery', false);
    h.sel('export-lang').value = 'pt';
    h.epub.click();
    await vi.waitFor(() => expect(h.clicks).toHaveLength(1));
    expect(h.clicks[0]!.download).toBe('w1.epub');
    expect(h.atCall.blob).toMatchObject({ pdfDisabled: true, epubDisabled: true });
    const status = h.fetchLog.map((f) => f.status);
    expect(status[0]).toBe(t('exportBuilding', 'en'));
    const z = zipMap(await blobBytes(h.blobs[0]!));
    expect(Object.keys(z)).toEqual([
      'mimetype', 'META-INF/container.xml', 'OEBPS/content.opf', 'OEBPS/toc.ncx', 'OEBPS/nav.xhtml', 'OEBPS/style.css',
      'OEBPS/part_mula.xhtml', 'OEBPS/part_attha.xhtml', 'OEBPS/glossary.xhtml',
      'OEBPS/fonts/GentiumBookPlus-Regular.ttf', 'OEBPS/fonts/GentiumBookPlus-Italic.ttf',
    ]);
    const gl = parseXml(z['OEBPS/glossary.xhtml']!.text);
    expect(Array.from(gl.querySelectorAll('p.glossary-entry')).map((p) => p.textContent)).toEqual(['kusala — hábil']);
    // in a Portuguese-only export Portuguese is the translation; pali line absent
    const mula = z['OEBPS/part_mula.xhtml']!.text;
    parseXml(mula);
    expect(mula).toContain('texto alfa');
    expect(mula).toContain('texto beta');
    expect(mula).toContain('texto gama');
    expect(mula).not.toContain('kusala alpha');
    expect(z['OEBPS/part_attha.xhtml']!.text).toContain('texto attha');
    const opf = z['OEBPS/content.opf']!.text;
    expect(opf).toContain('<dc:title>Work One</dc:title>');
    expect(opf).toContain('<dc:language>pt</dc:language>');
    expect(h.timers.map((x) => x.delay)).toEqual([60_000]);
    // fonts were loaded as bytes
    expect(Array.from(z['OEBPS/fonts/GentiumBookPlus-Regular.ttf']!.data)).toEqual(Array.from(TTF));
  });

  it('EPUB single part with a chapter range: only the chosen chapters are exported, and the title includes the part', async () => {
    const h = await setup({ currentId: 'w1' });
    for (const k of ['attha', 'ghost', 'mystery']) toggle(h, k, false);
    h.sel('export-from').value = '1';
    h.sel('export-to').value = '1';
    h.sel('export-lang').value = 'en';
    h.epub.click();
    await vi.waitFor(() => expect(h.clicks).toHaveLength(1));
    const z = zipMap(await blobBytes(h.blobs[0]!));
    const page = z['OEBPS/part_mula.xhtml']!.text;
    expect(page).toContain('beta text');
    expect(page).not.toContain('alpha text');
    expect(page).not.toContain('gamma text');
    expect(z['OEBPS/content.opf']!.text).toContain(`<dc:title>Work One — ${h.exp.getPartDisplayTitle('mula', 'Mūla', 'en')}</dc:title>`);
    // chunk files fetched in order
    expect(h.fetchLog.filter((f) => f.url.startsWith('data/works/')).map((f) => f.url)).toEqual(['data/works/w1/a.json', 'data/works/w1/b.json']);
  });

  it('chapter range is ignored for multi-part selections and each bound is optional / swapped when reversed', async () => {
    const h = await setup({ currentId: 'w1' });
    for (const k of ['attha', 'ghost', 'mystery']) toggle(h, k, false);
    h.sel('export-from').value = '2';
    h.sel('export-to').value = '0'; // reversed => swapped
    h.sel('export-lang').value = 'en';
    h.epub.click();
    await vi.waitFor(() => expect(h.clicks).toHaveLength(1));
    let page = zipMap(await blobBytes(h.blobs[0]!))['OEBPS/part_mula.xhtml']!.text;
    expect(page).toContain('alpha text');
    expect(page).toContain('gamma text');
    await h.waitIdle();

    // empty "to" = until the end; "from" empty = from the start
    h.sel('export-from').value = '';
    h.sel('export-to').value = '';
    h.epub.click();
    await vi.waitFor(() => expect(h.clicks).toHaveLength(2));
    page = zipMap(await blobBytes(h.blobs[1]!))['OEBPS/part_mula.xhtml']!.text;
    expect(page).toContain('alpha text');
    expect(page).toContain('gamma text');
    await h.waitIdle();

    // two parts selected: the range selectors are hidden and the range is not applied
    toggle(h, 'attha', true);
    h.sel('export-from').value = '2';
    h.sel('export-to').value = '2';
    h.epub.click();
    await vi.waitFor(() => expect(h.clicks).toHaveLength(3));
    const z = zipMap(await blobBytes(h.blobs[2]!));
    expect(z['OEBPS/part_mula.xhtml']!.text).toContain('alpha text');
  });

  it('PDF single work: embeds fonts, opens the print window, builds a title from work and part, uses the author for the group, links terms locally', async () => {
    const h = await setup({ currentId: 'w1' });
    for (const k of ['mula', 'ghost', 'mystery']) toggle(h, k, false);
    h.sel('export-lang').value = 'pali+pt';
    h.pdf.click();
    await vi.waitFor(() => expect(h.open).toHaveBeenCalled());
    expect(h.atCall.open).toEqual({ status: t('exportPreparingPdf', 'en'), pdfDisabled: true });
    const regFetch = h.fetchLog.find((f) => f.url.includes('Regular'))!;
    expect(regFetch.status).toBe(t('exportEmbeddingFont', 'en'));
    await h.waitIdle();
    const html = new TextDecoder().decode(await blobBytes(h.blobs[0]!));
    const doc = new DOMParser().parseFromString(html, 'text/html');
    expect(doc.title).toBe(`Work One — ${h.exp.getPartDisplayTitle('attha', 'Aṭṭhakathā', 'pt')}`);
    expect(doc.querySelector('meta[name="author"]')!.getAttribute('content')).toBe('Tipiṭaka (Chaṭṭha Saṅgāyana) · Ācariya Buddhaghosa · Ācariya Dhammapāla');
    expect(html).toContain("src: url('data:font/ttf;base64,");
    expect(doc.querySelector('#part_attha_top')).not.toBeNull();
    expect(doc.querySelector('#part_mula_top')).toBeNull();
    expect(doc.querySelectorAll('p.glossary-entry')).toHaveLength(0); // glossary term 'kusala' only occurs in the mula part
    expect(h.timers.map((x) => x.delay)).toEqual([120_000]);
  });

  it('PDF with the used glossary term: appendix entry and local #dict links; empty slug falls back to "export.html" when popups are blocked', async () => {
    const h = await setup({ currentId: 'sym.x', popup: false });
    pickWork(h, 'w1');
    for (const k of ['attha', 'ghost', 'mystery']) toggle(h, k, false);
    h.sel('export-lang').value = 'pt';
    h.pdf.click();
    await vi.waitFor(() => expect(h.clicks).toHaveLength(1));
    const html = new TextDecoder().decode(await blobBytes(h.blobs[0]!));
    const doc = new DOMParser().parseFromString(html, 'text/html');
    expect(Array.from(doc.querySelectorAll('p.glossary-entry')).map((p) => p.textContent)).toEqual(['kusala — hábil']);
    expect(h.clicks[0]!.download).toBe('work_one_mula_texto_raiz.html');
    await h.waitIdle();

    pickWork(h, 'sym.x');
    h.sel('export-lang').value = 'en';
    h.pdf.click();
    await vi.waitFor(() => expect(h.clicks).toHaveLength(2));
    expect(h.clicks[1]!.download).toBe('export.html');
    expect(h.alertSpy).toHaveBeenCalledTimes(2);
  });

  it('commentary works are exported with English-base lines and the commentary author', async () => {
    const h = await setup({ currentId: 'cm' });
    h.sel('export-lang').value = 'pali+pt';
    h.pdf.click();
    await vi.waitFor(() => expect(h.open).toHaveBeenCalled());
    await h.waitIdle();
    const html = new TextDecoder().decode(await blobBytes(h.blobs[0]!));
    expect(html).toContain('<span class="line pali" lang="en">Comm title</span>');
    expect(html).toContain('<meta name="author" content="A. Author"/>');
  });

  it.each(['bad', 'all_works'])('%s: when a text cannot be loaded nothing is saved and the message names it', async (work) => {
    const h = await setup({ currentId: 'w1', manifest: WITH_BROKEN });
    pickWork(h, work);
    h.epub.click();
    const place = `Broken — ${h.exp.getPartDisplayTitle('mula', 'M', 'en')}`;
    await vi.waitFor(() => expect(h.status()).toBe(`Could not load “${place}”. Nothing was exported; check your connection and try again.`), 5000);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('export failed'), expect.objectContaining({ message: `Could not load ${place}` }));
    expect(h.fetchLog.filter((f) => f.url.endsWith('nope.json'))).toHaveLength(3);
    expect(h.blobs).toHaveLength(0);
    expect(h.pdf.disabled).toBe(false);
    expect(h.epub.disabled).toBe(false);
  });

  it('single work: another failure shows the general message', async () => {
    const h = await setup({ currentId: 'w1' });
    (URL.createObjectURL as any).mockImplementation(() => { throw new Error('blob failure'); });
    h.epub.click();
    await vi.waitFor(() => expect(h.status()).toBe(t('exportFailed', 'en')));
  });

  it('font loading problems in the EPUB path only warn and produce an EPUB without fonts', async () => {
    const h = await setup({ currentId: 'sym.x', fonts: 'throw' });
    h.epub.click();
    await vi.waitFor(() => expect(h.clicks).toHaveLength(1));
    expect(console.warn).toHaveBeenCalledWith('Fonts not found', expect.objectContaining({ message: 'font failure' }));
    const names = unzip(await blobBytes(h.blobs[0]!)).map((i) => i.name);
    expect(names.some((n) => n.includes('fonts/'))).toBe(false);
    expect(h.clicks[0]!.download).toBe('sym-x.epub');
  });

  it('a missing italic font only drops the italic file', async () => {
    const h2 = await setup({ currentId: 'sym.x', fonts: 'italic404' });
    h2.epub.click();
    await vi.waitFor(() => expect(h2.clicks).toHaveLength(1));
    const names2 = unzip(await blobBytes(h2.blobs[0]!)).map((i) => i.name);
    expect(names2).toContain('OEBPS/fonts/GentiumBookPlus-Regular.ttf');
    expect(names2).not.toContain('OEBPS/fonts/GentiumBookPlus-Italic.ttf');
  });

  it('works without the glossary (dictionary unavailable): no glossary page and no glossary link target', async () => {
    const h = await setup({ currentId: 'sym.x', glossary: false });
    h.epub.click();
    await vi.waitFor(() => expect(h.clicks).toHaveLength(1));
    const names = unzip(await blobBytes(h.blobs[0]!)).map((i) => i.name);
    expect(names).not.toContain('OEBPS/glossary.xhtml');
  });
});


describe('initExportPanel: remaining branches', () => {
  const DUP = [
    { h: 'kusala', en: 'first', pt: 'primeiro', es: 'primero' },
    { h: 'kusala / wholesome', en: 'second', pt: 'segundo', es: 'segundo' },
  ];
  const dictLinks = (html: string) => Array.from(html.matchAll(/href="([^"]*#dict_\d+)"/g)).map((m) => m[1]);

  it('single work: when two glossary entries share a headword the first one owns the term id', async () => {
    const h = await setup({ currentId: 'w1', entries: DUP });
    for (const k of ['attha', 'ghost', 'mystery']) toggle(h, k, false);
    h.sel('export-lang').value = 'pt';
    h.pdf.click();
    await vi.waitFor(() => expect(h.open).toHaveBeenCalled());
    await h.waitIdle();
    const html = new TextDecoder().decode(await blobBytes(h.blobs[0]!));
    const doc = new DOMParser().parseFromString(html, 'text/html');
    // both entries are present in the appendix (they are distinct glossary rows)
    expect(Array.from(doc.querySelectorAll('p.glossary-entry')).map((p) => p.textContent)).toEqual(['kusala — primeiro', 'kusala / wholesome — segundo']);
    // every entry gets a unique id and every link resolves to one of them
    expect(Array.from(doc.querySelectorAll('p.glossary-entry')).map((p) => p.id)).toEqual(['dict_0', 'dict_1']);
    const links = dictLinks(html);
    expect(links.length).toBeGreaterThan(0);
    for (const l of links) expect(doc.getElementById(l.slice(1))).not.toBeNull();
  });

  it('all-works PDF and EPUB: duplicate headwords keep the first term id', async () => {
    const h = await setup({ entries: DUP });
    h.sel('export-lang').value = 'pt';
    h.pdf.click();
    await vi.waitFor(() => expect(h.open).toHaveBeenCalled());
    await h.waitIdle();
    const html = new TextDecoder().decode(await blobBytes(h.blobs[0]!));
    const pdfDoc = new DOMParser().parseFromString(html, 'text/html');
    expect(Array.from(pdfDoc.querySelectorAll('p.glossary-entry')).map((p) => p.id)).toEqual(['dict_0', 'dict_1']);
    expect(dictLinks(html).length).toBeGreaterThan(0);
    for (const l of dictLinks(html)) expect(pdfDoc.getElementById(l.slice(1))).not.toBeNull();
    h.epub.click();
    await vi.waitFor(() => expect(h.clicks).toHaveLength(1));
    await h.waitIdle();
    const z = zipMap(await blobBytes(h.blobs[1]!));
    const gl = parseXml(z['OEBPS/glossary.xhtml']!.text);
    expect(Array.from(gl.querySelectorAll('p.glossary-entry')).map((p) => p.getAttribute('id'))).toEqual(['dict_0', 'dict_1']);
    const links = dictLinks(z['OEBPS/work_001_mula.xhtml']!.text);
    expect(links.length).toBeGreaterThan(0);
    for (const l of links) {
      expect(l.startsWith('glossary.xhtml#')).toBe(true);
      expect(gl.getElementById(l.split('#')[1]!)).not.toBeNull();
    }
  });

  it('EPUB single work: a missing regular font (HTTP error) leaves italic only', async () => {
    const h = await setup({ currentId: 'sym.x', fonts: 'reg404' });
    h.epub.click();
    await vi.waitFor(() => expect(h.clicks).toHaveLength(1));
    const names = unzip(await blobBytes(h.blobs[0]!)).map((i) => i.name);
    expect(names).toContain('OEBPS/fonts/GentiumBookPlus-Italic.ttf');
    expect(names).not.toContain('OEBPS/fonts/GentiumBookPlus-Regular.ttf');
  });

  it('parts that are declared without a definition are skipped when exporting', async () => {
    const h = await setup({ currentId: 'w1' });
    expect(checked(h).map(([k]) => k)).toEqual(['mula', 'attha', 'ghost', 'mystery']);
    h.sel('export-lang').value = 'en';
    h.epub.click();
    await vi.waitFor(() => expect(h.clicks).toHaveLength(1));
    const names = unzip(await blobBytes(h.blobs[0]!)).map((i) => i.name);
    expect(names.filter((n) => n.includes('part_'))).toEqual(['OEBPS/part_mula.xhtml', 'OEBPS/part_attha.xhtml', 'OEBPS/part_mystery.xhtml']);
  });
});
