import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DOSSIERS, findDossier, clearDossierCache, loadAndRenderDossier, localizeDossierChrome } from '../../src/dossier.js';

const ID = 'sukkhavipassaka';

function mockHtml(html: string) {
  const fn = vi.fn(async () => new Response(html, { status: 200 }));
  globalThis.fetch = fn as any;
  return fn;
}

const RICH = `
<div class="dossier-root">
  <p id="dossier-status"></p>
  <span id="chrome-text" data-dossier-i18n="dossierFilterAll">x</span>
  <span id="chrome-empty" data-dossier-i18n="">keep-text</span>
  <span id="chrome-html" data-dossier-i18n-html="dossierFilterAll">x</span>
  <span id="chrome-html-empty" data-dossier-i18n-html="">keep-html</span>
  <span id="chrome-aria" data-dossier-i18n-aria-label="dossierToolbarAria">x</span>
  <span id="chrome-aria-empty" data-dossier-i18n-aria-label="" aria-label="orig">x</span>
  <span id="chrome-title" data-dossier-i18n-title="dossierFontInc">x</span>
  <span id="chrome-title-empty" data-dossier-i18n-title="" title="orig-title">x</span>
  <table class="dossier-table"><tbody><tr><td>a</td></tr></tbody></table>
  <div class="dossier-toolbar" role="toolbar">
    <button class="dossier-filter-btn" data-filter="all">All</button>
    <button class="dossier-filter-btn" data-filter="sutta"> Sutta </button>
    <button class="dossier-filter-btn" id="no-filter"></button>
    <button id="dossier-font-dec">-</button>
    <button id="dossier-font-reset">0</button>
    <button id="dossier-font-inc">+</button>
  </div>
  <section class="dossier-stratum-section" data-stratum="sutta" id="sec-sutta">
    <article class="dossier-passage-card" data-passage-num="1" id="custom-id" data-category="sutta"><h3> First </h3></article>
    <article class="dossier-passage-card" data-passage-num="2" data-category="abhidhamma"><h3>Second</h3></article>
  </section>
  <section class="dossier-stratum-section" data-stratum="abhidhamma" id="sec-abhi">
    <article class="dossier-passage-card" data-passage-num="3"></article>
    <article class="dossier-passage-card" data-passage-num=""></article>
  </section>
  <article class="dossier-passage-card" data-passage-num="9" id="orphan"><h3>Orphan</h3></article>
</div>`;

describe('dossier.ts full-branch coverage', () => {
  beforeEach(() => {
    clearDossierCache();
    vi.useRealTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('localizeDossierChrome', () => {
    it('sets text/html/aria/title for non-empty keys and leaves empty keys untouched; sets table CSS labels per language', () => {
      const host = document.createElement('div');
      host.innerHTML = RICH;
      const root = host.querySelector<HTMLElement>('.dossier-root')!;
      localizeDossierChrome(root, 'pt');
      expect(root.querySelector('#chrome-text')!.textContent).toBe('Todos os Estratos (55)');
      expect(root.querySelector('#chrome-html')!.innerHTML).toBe('Todos os Estratos (55)');
      expect(root.querySelector('#chrome-aria')!.getAttribute('aria-label')).toBe('Filtrar passagens e ajustar tipografia');
      expect((root.querySelector('#chrome-title') as HTMLElement).title).toBe('Aumentar tamanho da fonte: A+');
      // empty keys: nothing overwritten
      expect(root.querySelector('#chrome-empty')!.textContent).toBe('keep-text');
      expect(root.querySelector('#chrome-html-empty')!.innerHTML).toBe('keep-html');
      expect(root.querySelector('#chrome-aria-empty')!.getAttribute('aria-label')).toBe('orig');
      expect((root.querySelector('#chrome-title-empty') as HTMLElement).title).toBe('orig-title');
      const table = root.querySelector<HTMLElement>('.dossier-table')!;
      expect(table.style.getPropertyValue('--label-pali')).toBe('"Pāli"');
      expect(table.style.getPropertyValue('--label-eng')).toBe('"Inglês"');
      localizeDossierChrome(root, 'es');
      expect(table.style.getPropertyValue('--label-eng')).toBe('"Inglés"');
      expect(root.querySelector('#chrome-text')!.textContent).toBe('Todos los Estratos (55)');
      localizeDossierChrome(root, 'en');
      expect(table.style.getPropertyValue('--label-eng')).toBe('"English"');
      expect(root.querySelector('#chrome-text')!.textContent).toBe('All Strata (55)');
    });

    it('works when there is no .dossier-table (no CSS vars, no throw)', () => {
      const root = document.createElement('div');
      root.innerHTML = '<span data-dossier-i18n="dossierTextSizeLabel"></span>';
      localizeDossierChrome(root, 'en');
      expect(root.querySelector('span')!.textContent).toBe('Text size:');
      expect(root.querySelector('.dossier-table')).toBeNull();
    });
  });

  describe('loadAndRenderDossier', () => {
    it('unknown dossier id resolves null without fetching; findDossier returns the entry or null', async () => {
      const f = mockHtml(RICH);
      const c = document.createElement('div');
      c.innerHTML = '<b>keep</b>';
      expect(await loadAndRenderDossier('nope', c, 'en')).toBeNull();
      expect(f).not.toHaveBeenCalled();
      expect(c.innerHTML).toBe('<b>keep</b>');
      expect(findDossier('nope')).toBeNull();
      expect(findDossier(ID)).toBe(DOSSIERS[0]);
      expect(DOSSIERS[0]!.path).toBe('data/dossiers/sukkhavipassaka.html');
    });

    it('fetches once, caches HTML (second load does not refetch) and returns null if isStale() is true without touching DOM', async () => {
      const f = mockHtml(RICH);
      const c1 = document.createElement('div');
      c1.innerHTML = '<i>previous</i>';
      const stale = await loadAndRenderDossier(ID, c1, 'en', null, () => true);
      expect(stale).toBeNull();
      expect(c1.innerHTML).toBe('<i>previous</i>');
      expect(f).toHaveBeenCalledTimes(1);
      expect(f).toHaveBeenCalledWith('data/dossiers/sukkhavipassaka.html');
      // HTML cached even though stale: second call does not refetch
      const c2 = document.createElement('div');
      const ctrl = await loadAndRenderDossier(ID, c2, 'en', null, () => false);
      expect(ctrl!.id).toBe(ID);
      expect(f).toHaveBeenCalledTimes(1);
      expect(c2.querySelector('.dossier-root')).not.toBeNull();
    });

    it('rejects on non-ok responses with the HTTP status and does not cache', async () => {
      globalThis.fetch = vi.fn(async () => new Response('x', { status: 503 })) as any;
      await expect(loadAndRenderDossier(ID, document.createElement('div'), 'en')).rejects.toThrow(
        'HTTP 503 loading dossier sukkhavipassaka'
      );
      const f = mockHtml(RICH);
      await loadAndRenderDossier(ID, document.createElement('div'), 'en');
      expect(f).toHaveBeenCalledTimes(1);
    });

    it('treats an empty cached/served body as not cached (refetches)', async () => {
      const f = mockHtml('');
      await loadAndRenderDossier(ID, document.createElement('div'), 'en');
      await loadAndRenderDossier(ID, document.createElement('div'), 'en');
      expect(f).toHaveBeenCalledTimes(2);
    });

    it('collects passages with fallbacks (num=0 for empty attr, default stratum sutta, generated element id, trimmed title)', async () => {
      mockHtml(RICH);
      const c = document.createElement('div');
      const ctrl = (await loadAndRenderDossier(ID, c, 'en'))!;
      expect(ctrl.passages).toEqual([
        { num: 1, title: 'First', stratum: 'sutta', elementId: 'custom-id' },
        { num: 2, title: 'Second', stratum: 'abhidhamma', elementId: 'dossier-passage-2' },
        { num: 3, title: '', stratum: 'sutta', elementId: 'dossier-passage-3' },
        { num: 0, title: '', stratum: 'sutta', elementId: 'dossier-passage-0' },
        { num: 9, title: 'Orphan', stratum: 'sutta', elementId: 'orphan' },
      ]);
    });

    it('filter buttons: aria-pressed toggles, sections hidden, status announces trimmed label; button without data-filter falls back to "all" and empty label is not announced', async () => {
      mockHtml(RICH);
      const c = document.createElement('div');
      await loadAndRenderDossier(ID, c, 'en');
      const status = c.querySelector('#dossier-status')!;
      const [btnAll, btnSutta, btnNone] = Array.from(c.querySelectorAll<HTMLButtonElement>('.dossier-filter-btn'));
      btnSutta!.click();
      expect(status.textContent).toBe('Sutta');
      expect(btnSutta!.getAttribute('aria-pressed')).toBe('true');
      expect(btnAll!.getAttribute('aria-pressed')).toBe('false');
      expect(c.querySelector<HTMLElement>('#sec-sutta')!.hidden).toBe(false);
      expect(c.querySelector<HTMLElement>('#sec-abhi')!.hidden).toBe(true);
      // filter-less button -> "all": nobody matches data-filter === 'all' except btnAll
      status.textContent = 'untouched';
      btnNone!.click();
      expect(btnAll!.getAttribute('aria-pressed')).toBe('true');
      expect(btnSutta!.getAttribute('aria-pressed')).toBe('false');
      expect(c.querySelector<HTMLElement>('#sec-abhi')!.hidden).toBe(false);
      expect(status.textContent).toBe('All');
      // unknown filter: no button matches -> empty label -> no announcement
      status.textContent = 'untouched';
      btnNone!.dataset.filter = 'zzz';
      btnNone!.click();
      expect(status.textContent).toBe('untouched');
      expect(c.querySelector<HTMLElement>('#sec-sutta')!.hidden).toBe(true);
      expect(c.querySelector<HTMLElement>('#sec-abhi')!.hidden).toBe(true);
      expect(btnNone!.getAttribute('aria-pressed')).toBe('true');
    });

    it('matching button with whitespace-only label produces empty label -> no announcement', async () => {
      mockHtml(RICH);
      const c = document.createElement('div');
      await loadAndRenderDossier(ID, c, 'en');
      const status = c.querySelector('#dossier-status')!;
      status.textContent = 'untouched';
      const blank = c.querySelector<HTMLButtonElement>('#no-filter')!;
      blank.dataset.filter = 'blank';
      blank.textContent = '   ';
      blank.click();
      expect(blank.getAttribute('aria-pressed')).toBe('true');
      expect(status.textContent).toBe('untouched');
      blank.textContent = '';
      blank.click();
      expect(blank.getAttribute('aria-pressed')).toBe('true');
      expect(status.textContent).toBe('untouched');
    });

    it('font controls clamp to [15,24], announce localized label, dec/inc do nothing at limits', async () => {
      mockHtml(RICH);
      const c = document.createElement('div');
      await loadAndRenderDossier(ID, c, 'es');
      const root = c.querySelector<HTMLElement>('.dossier-root')!;
      const status = c.querySelector('#dossier-status')!;
      const dec = c.querySelector<HTMLButtonElement>('#dossier-font-dec')!;
      const inc = c.querySelector<HTMLButtonElement>('#dossier-font-inc')!;
      const reset = c.querySelector<HTMLButtonElement>('#dossier-font-reset')!;
      const size = () => root.style.getPropertyValue('--dossier-font-size');
      expect(size()).toBe('');
      dec.click();
      expect(size()).toBe('17px');
      expect(status.textContent).toBe('Tamaño del texto: 17px');
      for (let i = 0; i < 2; i++) dec.click();
      expect(size()).toBe('15px');
      status.textContent = 'x';
      dec.click(); // at MIN: no-op, no announce
      expect(size()).toBe('15px');
      expect(status.textContent).toBe('x');
      reset.click();
      expect(size()).toBe('18px');
      for (let i = 0; i < 6; i++) inc.click();
      expect(size()).toBe('24px');
      status.textContent = 'y';
      inc.click(); // at MAX: no-op
      expect(size()).toBe('24px');
      expect(status.textContent).toBe('y');
    });

    it('localize() switches language used by later font announcements and re-localizes chrome', async () => {
      mockHtml(RICH);
      const c = document.createElement('div');
      const ctrl = (await loadAndRenderDossier(ID, c, 'en'))!;
      ctrl.localize('pt');
      expect(c.querySelector('#chrome-text')!.textContent).toBe('Todos os Estratos (55)');
      c.querySelector<HTMLButtonElement>('#dossier-font-inc')!.click();
      expect(c.querySelector('#dossier-status')!.textContent).toBe('Tamanho do texto: 19px');
    });

    it('works without status element, toolbar, or .dossier-root (falls back to container)', async () => {
      mockHtml(
        `<div class="dossier-stratum-section" data-stratum="sutta"><div class="dossier-passage-card" data-passage-num="4"><h3>T</h3></div></div>
         <button class="dossier-filter-btn" data-filter="sutta">Sutta</button><button id="dossier-font-inc">+</button>`
      );
      const c = document.createElement('div');
      const ctrl = (await loadAndRenderDossier(ID, c, 'en'))!;
      expect(c.querySelector('.dossier-root')).toBeNull();
      expect(ctrl.passages).toEqual([{ num: 4, title: 'T', stratum: 'sutta', elementId: 'dossier-passage-4' }]);
      // announce with no status element: must not throw and must not create one
      c.querySelector<HTMLButtonElement>('.dossier-filter-btn')!.click();
      c.querySelector<HTMLButtonElement>('#dossier-font-inc')!.click();
      expect(c.querySelector('#dossier-status')).toBeNull();
      // font var is set on the container since it is the root
      expect(c.style.getPropertyValue('--dossier-font-size')).toBe('19px');
    });

    it('no toolbar buttons: toolbar present but empty gets no roving handlers/tabindex', async () => {
      mockHtml('<div class="dossier-root"><div class="dossier-toolbar"></div></div>');
      const c = document.createElement('div');
      const ctrl = await loadAndRenderDossier(ID, c, 'en');
      expect(ctrl!.passages).toEqual([]);
      expect(c.querySelector('.dossier-toolbar')!.children.length).toBe(0);
    });
  });

  describe('scrolling', () => {
    it('initialPassageNum scrolls & flashes the card (removes flash after 1600ms) and does not reset scrollTop', async () => {
      vi.useFakeTimers();
      mockHtml(RICH);
      const scrollIntoView = vi.fn();
      (HTMLElement.prototype as any).scrollIntoView = scrollIntoView;
      try {
        const c = document.createElement('div');
        const sets: number[] = [];
        Object.defineProperty(c, 'scrollTop', { configurable: true, get: () => 0, set: (v) => sets.push(v) });
        await loadAndRenderDossier(ID, c, 'en', 3);
        const card = c.querySelector<HTMLElement>('[data-passage-num="3"]')!;
        expect(scrollIntoView).toHaveBeenCalledTimes(1);
        expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
        expect(scrollIntoView.mock.contexts[0]).toBe(card);
        expect(card.classList.contains('seg-flash')).toBe(true);
        vi.advanceTimersByTime(1599);
        expect(card.classList.contains('seg-flash')).toBe(true);
        vi.advanceTimersByTime(1);
        expect(card.classList.contains('seg-flash')).toBe(false);
        expect(sets).toEqual([]);
      } finally {
        delete (HTMLElement.prototype as any).scrollIntoView;
      }
    });

    it('null / undefined / NaN initialPassageNum reset container.scrollTop to 0 and flash nothing; 0 is a valid number', async () => {
      mockHtml(RICH);
      for (const v of [null, undefined, NaN]) {
        const c = document.createElement('div');
        const sets: number[] = [];
        Object.defineProperty(c, 'scrollTop', { configurable: true, get: () => 0, set: (x) => sets.push(x) });
        await loadAndRenderDossier(ID, c, 'en', v as any);
        expect(sets).toEqual([0]);
        expect(c.querySelector('.seg-flash')).toBeNull();
      }
      // 0 is not null -> scroll attempted: card with data-passage-num="0" exists (empty attr is "" not "0"), so no card, no flash, no reset
      const c = document.createElement('div');
      const sets: number[] = [];
      Object.defineProperty(c, 'scrollTop', { configurable: true, get: () => 0, set: (x) => sets.push(x) });
      await loadAndRenderDossier(ID, c, 'en', 0);
      expect(sets).toEqual([]);
      expect(c.querySelector('.seg-flash')).toBeNull();
    });

    it('scrollToPassage for unknown number is a no-op; hidden parent section triggers filter "all" without announcing; visible/orphan cards do not reset filter', async () => {
      mockHtml(RICH);
      const c = document.createElement('div');
      const ctrl = (await loadAndRenderDossier(ID, c, 'en'))!;
      const status = c.querySelector('#dossier-status')!;
      const sutta = c.querySelector<HTMLButtonElement>('[data-filter="sutta"]')!;
      sutta.click();
      status.textContent = 'untouched';
      const abhi = c.querySelector<HTMLElement>('#sec-abhi')!;
      expect(abhi.hidden).toBe(true);
      ctrl.scrollToPassage(777);
      expect(abhi.hidden).toBe(true);
      expect(c.querySelector('.seg-flash')).toBeNull();
      // visible parent: filter unchanged
      ctrl.scrollToPassage(1);
      expect(abhi.hidden).toBe(true);
      expect(sutta.getAttribute('aria-pressed')).toBe('true');
      // orphan card (no parent section): filter unchanged
      ctrl.scrollToPassage(9);
      expect(abhi.hidden).toBe(true);
      expect(c.querySelector('#orphan')!.classList.contains('seg-flash')).toBe(true);
      // hidden parent: restores all, without announcement; scrollIntoView absent in jsdom -> still flashes
      ctrl.scrollToPassage(3);
      expect(abhi.hidden).toBe(false);
      expect(c.querySelector<HTMLElement>('[data-filter="all"]')!.getAttribute('aria-pressed')).toBe('true');
      expect(status.textContent).toBe('untouched');
      expect(c.querySelector('[data-passage-num="3"]')!.classList.contains('seg-flash')).toBe(true);
    });
  });

  describe('toolbar keyboard roving tabindex (fallback when focusGroup unsupported)', () => {
    async function mount(toolbarAttrs = '') {
      mockHtml(
        `<div class="dossier-root"><div class="dossier-toolbar" ${toolbarAttrs}>
          <button id="b0">0</button><button id="b1">1</button><button id="b2">2</button></div></div>`
      );
      const c = document.createElement('div');
      document.body.appendChild(c);
      await loadAndRenderDossier(ID, c, 'en');
      const tb = c.querySelector<HTMLElement>('.dossier-toolbar')!;
      const b = [0, 1, 2].map((i) => c.querySelector<HTMLButtonElement>('#b' + i)!);
      return { c, tb, b };
    }
    const key = (tb: HTMLElement, k: string) => {
      const ev = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
      tb.dispatchEvent(ev);
      return ev;
    };

    it('sets initial tabindex 0 on first button and -1 on others; focusin moves the 0 to the focused button', async () => {
      const { c, tb, b } = await mount();
      expect(b.map((x) => x.tabIndex)).toEqual([0, -1, -1]);
      b[2]!.focus();
      expect(b.map((x) => x.tabIndex)).toEqual([-1, -1, 0]);
      // focusin on the toolbar itself (not an item) changes nothing
      tb.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      expect(b.map((x) => x.tabIndex)).toEqual([-1, -1, 0]);
      c.remove();
    });

    it('horizontal LTR: ArrowRight/Left wrap, Home/End jump, handled keys preventDefault; other keys ignored', async () => {
      const { c, tb, b } = await mount();
      b[0]!.focus();
      expect(key(tb, 'ArrowRight').defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(b[1]);
      key(tb, 'ArrowRight');
      key(tb, 'ArrowRight');
      expect(document.activeElement).toBe(b[0]); // wrap
      key(tb, 'ArrowLeft');
      expect(document.activeElement).toBe(b[2]); // wrap backward
      key(tb, 'ArrowLeft');
      expect(document.activeElement).toBe(b[1]);
      key(tb, 'Home');
      expect(document.activeElement).toBe(b[0]);
      key(tb, 'End');
      expect(document.activeElement).toBe(b[2]);
      for (const k of ['ArrowDown', 'ArrowUp', 'a', 'Tab']) {
        const ev = key(tb, k);
        expect(ev.defaultPrevented).toBe(false);
        expect(document.activeElement).toBe(b[2]);
      }
      c.remove();
    });

    it('horizontal RTL: arrow directions invert', async () => {
      const { c, tb, b } = await mount('style="direction: rtl"');
      expect(getComputedStyle(tb).direction).toBe('rtl');
      b[1]!.focus();
      key(tb, 'ArrowRight');
      expect(document.activeElement).toBe(b[0]);
      key(tb, 'ArrowRight');
      expect(document.activeElement).toBe(b[2]);
      key(tb, 'ArrowLeft');
      expect(document.activeElement).toBe(b[0]);
      c.remove();
    });

    it('vertical orientation: ArrowDown/Up wrap, ArrowLeft/Right ignored', async () => {
      const { c, tb, b } = await mount('aria-orientation="vertical"');
      b[0]!.focus();
      expect(key(tb, 'ArrowDown').defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(b[1]);
      key(tb, 'ArrowDown');
      key(tb, 'ArrowDown');
      expect(document.activeElement).toBe(b[0]);
      key(tb, 'ArrowUp');
      expect(document.activeElement).toBe(b[2]);
      key(tb, 'ArrowUp');
      expect(document.activeElement).toBe(b[1]);
      for (const k of ['ArrowRight', 'ArrowLeft']) {
        expect(key(tb, k).defaultPrevented).toBe(false);
        expect(document.activeElement).toBe(b[1]);
      }
      key(tb, 'Home');
      expect(document.activeElement).toBe(b[0]);
      c.remove();
    });

    it('keydown while focus is outside the toolbar items is ignored (also when activeElement is null)', async () => {
      const { c, tb, b } = await mount();
      const outside = document.createElement('input');
      document.body.appendChild(outside);
      outside.focus();
      expect(key(tb, 'Home').defaultPrevented).toBe(false);
      expect(document.activeElement).toBe(outside);
      const spy = vi.spyOn(document, 'activeElement', 'get').mockReturnValue(null);
      expect(key(tb, 'End').defaultPrevented).toBe(false);
      spy.mockRestore();
      expect(b.map((x) => x.tabIndex)).toEqual([0, -1, -1]);
      outside.remove();
      c.remove();
    });

    it('native focusgroup support: no roving tabindex or key handling is installed', async () => {
      Object.defineProperty(HTMLElement.prototype, 'focusGroup', { configurable: true, value: '' });
      try {
        const { c, tb, b } = await mount();
        expect(b.map((x) => x.tabIndex)).toEqual([0, 0, 0]);
        b[0]!.focus();
        expect(key(tb, 'ArrowRight').defaultPrevented).toBe(false);
        expect(document.activeElement).toBe(b[0]);
        c.remove();
      } finally {
        delete (HTMLElement.prototype as any).focusGroup;
      }
    });
  });
});
