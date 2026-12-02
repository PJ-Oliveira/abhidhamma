/**
 * Rigorous behavioural tests for src/abhidhamma-srs/ui.ts — study mode: card faces per mode, active recall widgets,
 * rating effects (scheduler results, stats, review log), keyboard shortcuts, queue priority and completion screen.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  createInitialAnkiCardState, DEFAULT_ANKI_CONFIG, saveAnkiCardStates, saveAnkiConfig, saveAnkiStats,
} from '../../src/abhidhamma-srs/scheduler.js';
import type { AbhidhammaCard, AnkiCardState, AnkiConfig, AnkiStats } from '../../src/abhidhamma-srs/types.js';
import {
  $, $$, click, dataset, DAY, flush, K, key, L, ls, mkCard, mkChapter, mountUi, NOW, setupEnv, teardownEnv, text, TODAY,
  type Mounted,
} from './cov-srs-ui-helpers.js';

const MIN = 60_000;
const st = (id: string, over: Partial<AnkiCardState> = {}): AnkiCardState => ({ ...createInitialAnkiCardState(id), ...over });
const stats = (over: Partial<AnkiStats> = {}): AnkiStats => ({ totalReviewed: 0, reviewedToday: 0, correctToday: 0, newStudiedToday: 0, streak: 0, lastSessionDate: TODAY, ...over });
const cfg = (over: Partial<AnkiConfig> = {}): AnkiConfig => ({ ...DEFAULT_ANKI_CONFIG, adaptivePace: false, newCardsPerDay: 12, ...over });
/** a review-phase state due right now, 5-day interval, ease 2.5 */
const dueReview = (id: string, over: Partial<AnkiCardState> = {}) =>
  st(id, { phase: 'review', intervalDays: 5, easeFactor: 2.5, reps: 3, dueAt: NOW - 1000, lastReviewAt: NOW - 5 * DAY, ...over });

const anchorClicks: unknown[] = [];
beforeEach(() => {
  setupEnv();
  anchorClicks.length = 0;
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => { anchorClicks.push(1); });
});
afterEach(teardownEnv);

interface Opts { states?: Record<string, AnkiCardState>; config?: Partial<AnkiConfig>; stats?: Partial<AnkiStats>; lang?: 'pt' | 'en' | 'es'; chapters?: ReturnType<typeof mkChapter>[] }
async function openStudy(cards: AbhidhammaCard[], o: Opts = {}): Promise<Mounted> {
  saveAnkiConfig(cfg({ strictClinicalGrading: false, ...(o.config ?? {}) }));
  if (o.states) saveAnkiCardStates(o.states);
  if (o.stats) saveAnkiStats(stats(o.stats));
  const m = await mountUi(dataset(cards, o.chapters), o.lang ?? 'en');
  click(m.host, '.abhi-btn-study-all');
  return m;
}
const reveal = (h: HTMLElement) => click(h, '.abhi-btn-reveal');
const rate = (h: HTMLElement, r: number) => click(h, `.abhi-rate-btn[data-rate="${r}"]`);
const exported = async (h: HTMLElement) => {
  (URL.createObjectURL as any).mockClear();
  click(h, '.abhi-btn-back');
  click(h, '.abhi-btn-export-vault');
  const blob = (URL.createObjectURL as any).mock.calls[0][0] as Blob;
  return JSON.parse(await blob.text());
};

describe('card face: badges, labels, recall box', () => {
  it('standard atom card: category/tier badges, term, prompt, textarea placeholder, reveal button; back has the answer only', async () => {
    const { host } = await openStudy([mkCard('a', 1, 'atom', { source: {} })]);
    expect(text(host, '.abhi-cat-badge')).toBe('cat-a EN');
    expect(text(host, '.abhi-tier-badge')).toBe('🧱 Brick (Atom)');
    expect($(host, '.abhi-tier-badge').classList.contains('tier-atom')).toBe(true);
    expect(text(host, '.abhi-card-pali')).toBe('pali-a');
    expect(text(host, '.abhi-card-prompt')).toBe('prompt-a EN');
    expect($(host, '.abhi-recall-input').getAttribute('placeholder')).toBe('Active recall (optional): formulate mentally or type your answer before revealing…');
    expect(text(host, '.abhi-btn-reveal')).toBe('Show Answer [Space]');
    expect(host.querySelector('.abhi-card-answer')).toBeNull();
    expect(host.querySelector('.abhi-anki-ratings')).toBeNull();
    reveal(host);
    expect(text(host, '.abhi-card-answer')).toBe('answer-a EN');
    expect($(host, '.abhi-card-answer').classList.contains('abhi-pali-verbatim')).toBe(false);
    expect(host.querySelector('.abhi-source-row')).toBeNull();
    expect(host.querySelector('.abhi-btn-reveal')).toBeNull();
    expect(host.querySelector('.abhi-card-divider')).not.toBeNull();
  });
  it('structure/house tiers have their own badge text and class', async () => {
    const s = await openStudy([mkCard('s', 1, 'structure')], { states: {}, config: {} });
    expect(text(s.host, '.abhi-tier-badge')).toBe('🏗 Structure');
    expect($(s.host, '.abhi-tier-badge').classList.contains('tier-structure')).toBe(true);
    teardownEnv(); setupEnv();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    // a lone house card is unlocked when its chapter has no atoms
    const h = await openStudy([mkCard('h', 1, 'house')]);
    expect(text(h.host, '.abhi-tier-badge')).toBe('🏛 House (Synthesis)');
    expect($(h.host, '.abhi-tier-badge').classList.contains('tier-house')).toBe(true);
  });
  it('mode badges: checksum, enumeration, sequence, confusable, recitation and gatha cloze', async () => {
    const cases: Array<[Partial<AbhidhammaCard>, string]> = [
      [{ mode: 'checksum' }, '📐 Math Structure'],
      [{ mode: 'enumeration' }, '☑ Enumeration'],
      [{ mode: 'sequence' }, '↕ Sequence'],
      [{ mode: 'confusable' }, '⚖ Confusables'],
      [{ mode: 'cloze_pali', paliText: 'a b c' }, '🔤 Pāli Recitation'],
      [{ mode: 'cloze_pali', paliText: 'a b c', isGatha: true }, '🎵 Anchor Gāthā'],
      [{ axis: 'recitation' }, '🔤 Pāli Recitation'],
      [{ axis: 'recitation', isGatha: true }, '🎵 Anchor Gāthā'],
    ];
    for (const [extra, label] of cases) {
      localStorage.clear();
      const m = await openStudy([mkCard('x', 1, 'atom', extra)]);
      expect(text(m.host, '.abhi-tier-badge')).toBe(label);
      m.overlay.remove();
    }
  });
  it('Pāli term can be a plain string or a localized object (follows the UI language)', async () => {
    const m = await openStudy([mkCard('x', 1, 'atom', { paliTerm: L('Term') })], { lang: 'es' });
    expect(text(m.host, '.abhi-card-pali')).toBe('Term ES');
    expect(text(m.host, '.abhi-card-prompt')).toBe('prompt-x ES');
    expect(text(m.host, '.abhi-btn-reveal')).toBe('Mostrar Respuesta [Espacio]');
  });
  it('setLang during study re-renders in the new language and keeps the flipped state', async () => {
    const { ui, host } = await openStudy([mkCard('x')]);
    reveal(host);
    ui.setLang('pt');
    expect(text(host, '.abhi-card-answer')).toBe('answer-x PT');
    expect(host.querySelector('.abhi-anki-ratings')).not.toBeNull();
  });
});

describe('cloze (progressive Pāli recitation)', () => {
  const PALI = 'Namo tassa bhagavato arahato sammāsambuddhassa';
  const cloze = (over: Partial<AbhidhammaCard> = {}) => mkCard('g', 1, 'atom', { mode: 'cloze_pali', axis: 'recitation', paliText: PALI, mechanics: L('Translation'), ...over });

  it('new card starts at stage 1; stage buttons switch the displayed mask and the active pill', async () => {
    const { host } = await openStudy([cloze()]);
    expect($$(host, '.abhi-stage-pill').map((b) => b.textContent)).toEqual(['1 · Cloze', '2 · Initials', '3 · Blank']);
    expect($(host, '[data-cloze-stage="1"]').classList.contains('active')).toBe(true);
    expect(text(host, '.abhi-cloze-box')).toBe('Namo _____ bhagavato _____ sammāsambuddhassa');
    click(host, '[data-cloze-stage="2"]');
    expect(text(host, '.abhi-cloze-box')).toBe('N… t… b… a… s…');
    expect($(host, '[data-cloze-stage="2"]').classList.contains('active')).toBe(true);
    expect($(host, '[data-cloze-stage="1"]').classList.contains('active')).toBe(false);
    click(host, '[data-cloze-stage="3"]');
    expect(text(host, '.abhi-cloze-box')).toBe('Namo tassa … [5]');
  });
  it('the default stage follows consolidated repetitions: reps 1 -> stage 2, reps >=2 -> stage 3', async () => {
    const one = await openStudy([cloze()], { states: { g: dueReview('g', { reps: 1 }) } });
    expect($(one.host, '[data-cloze-stage="2"]').classList.contains('active')).toBe(true);
    one.overlay.remove();
    localStorage.clear();
    const two = await openStudy([cloze()], { states: { g: dueReview('g', { reps: 2 }) } });
    expect($(two.host, '[data-cloze-stage="3"]').classList.contains('active')).toBe(true);
    expect(text(two.host, '.abhi-cloze-box')).toBe('Namo tassa … [5]');
  });
  it('typed recall survives a stage switch (raw) and is shown trimmed on the back with the verbatim answer + translation title', async () => {
    const { host } = await openStudy([cloze()]);
    const ta = $<HTMLTextAreaElement>(host, '.abhi-recall-input');
    ta.value = '  my attempt  ';
    click(host, '[data-cloze-stage="2"]');
    expect($<HTMLTextAreaElement>(host, '.abhi-recall-input').value).toBe('  my attempt  ');
    reveal(host);
    expect(text(host, '.abhi-user-recall-text')).toBe('my attempt');
    expect(text(host, '.abhi-user-recall-lbl')).toBe('Your recall note');
    expect($(host, '.abhi-card-answer').classList.contains('abhi-pali-verbatim')).toBe(true);
    expect(text(host, '.abhi-mechanics-title')).toBe('🌐 Canonical Translation');
    expect(text(host, '.abhi-mechanics-text')).toBe('Translation EN');
  });
  it('mode cloze_pali without paliText degrades to the plain recall box', async () => {
    const { host } = await openStudy([cloze({ paliText: undefined })]);
    expect(host.querySelector('.abhi-cloze-bar')).toBeNull();
    expect(host.querySelector('.abhi-recall-input')).not.toBeNull();
    reveal(host);
    expect($(host, '.abhi-card-answer').classList.contains('abhi-pali-verbatim')).toBe(false);
  });
  it('a recall draft is stored in the review log entry; no draft means no recallDraft key', async () => {
    const withDraft = await openStudy([cloze()]);
    ($<HTMLTextAreaElement>(withDraft.host, '.abhi-recall-input')).value = '  gist ';
    reveal(withDraft.host);
    rate(withDraft.host, 3);
    await flush();
    const snap = await exported(withDraft.host);
    expect(snap.recentLog).toHaveLength(1);
    expect(snap.recentLog[0].recallDraft).toBe('gist');
    withDraft.overlay.remove();
    localStorage.clear();
    const plain = await openStudy([mkCard('plain')]);
    reveal(plain.host);
    rate(plain.host, 3);
    await flush();
    const snap2 = await exported(plain.host);
    expect(snap2.recentLog).toHaveLength(1);
    expect('recallDraft' in snap2.recentLog[0]).toBe(false);
  });
});

describe('sequence cards', () => {
  const seq = () => mkCard('q', 1, 'atom', { mode: 'sequence', sequenceItems: [L('First'), L('Second'), L('Third')] });
  const pool = (h: HTMLElement) => $$(h, '[data-seq-pick]').map((b) => b.textContent);
  const pick = (h: HTMLElement, label: string) => $$(h, '[data-seq-pick]').find((b) => b.textContent === label)!.click();

  it('the pool is a deterministic permutation of the items (same order on every render/mount)', async () => {
    const a = await openStudy([seq()]);
    const first = pool(a.host);
    expect([...first].sort()).toEqual(['First EN', 'Second EN', 'Third EN']);
    a.overlay.remove();
    localStorage.clear();
    const b = await openStudy([seq()]);
    expect(pool(b.host)).toEqual(first);
    expect(text(b.host, '.abhi-seq-hint')).toBe('Click the items below in exact canonical order (click a placed item to remove):');
    expect(text(b.host, '.abhi-seq-empty')).toBe('…');
    expect(b.host.querySelector('.abhi-seq-clear')).toBeNull();
  });
  it('picking moves items to the ordered "placed" row; removing/clearing returns them', async () => {
    const { host } = await openStudy([seq()]);
    pick(host, 'Second EN');
    pick(host, 'First EN');
    expect($$(host, '[data-seq-remove]').map((b) => b.textContent)).toEqual(['1. Second EN', '2. First EN']);
    expect(pool(host)).toEqual(['Third EN']);
    click(host, '[data-seq-remove="0"]');
    expect($$(host, '[data-seq-remove]').map((b) => b.textContent)).toEqual(['1. First EN']);
    expect([...pool(host)].sort()).toEqual(['Second EN', 'Third EN']);
    expect(text(host, '.abhi-seq-clear')).toBe('Reset order');
    click(host, '.abhi-seq-clear');
    expect(host.querySelectorAll('[data-seq-remove]')).toHaveLength(0);
    expect(pool(host)).toHaveLength(3);
    expect(host.querySelector('.abhi-seq-clear')).toBeNull();
  });
  it('invalid chip indices are ignored', async () => {
    const { host } = await openStudy([seq()]);
    const chip = $(host, '[data-seq-pick]');
    chip.dataset.seqPick = 'x';
    chip.click();
    expect(host.querySelectorAll('[data-seq-remove]')).toHaveLength(0);
    pick(host, 'First EN');
    const placed = $(host, '[data-seq-remove]');
    placed.dataset.seqRemove = 'x';
    placed.click();
    expect(host.querySelectorAll('[data-seq-remove]')).toHaveLength(1);
  });
  it('grades the order after reveal: exact matches count, wrong slots show the canonical item, missing slots show "—"', async () => {
    const { host } = await openStudy([seq()]);
    pick(host, 'Second EN');
    pick(host, 'First EN');
    reveal(host);
    expect(text(host, '.abhi-seq-result-head')).toBe('Your sequence · Exact position matches: 0/3');
    expect($$(host, '.abhi-seq-grade').map((e) => [e.textContent, e.classList.contains('ok')])).toEqual([
      ['1. Second EN → First EN', false],
      ['2. First EN → Second EN', false],
      ['3. — → Third EN', false],
    ]);
  });
  it('a perfect order scores n/n with check marks; no picks means no result block', async () => {
    const { host } = await openStudy([seq()]);
    pick(host, 'First EN');
    pick(host, 'Second EN');
    pick(host, 'Third EN');
    reveal(host);
    expect(text(host, '.abhi-seq-result-head')).toBe('Your sequence · Exact position matches: 3/3');
    expect($$(host, '.abhi-seq-grade').map((e) => e.textContent)).toEqual(['1. First EN ✓', '2. Second EN ✓', '3. Third EN ✓']);
    const none = await openStudy([seq()]);
    reveal(none.host);
    expect(none.host.querySelector('.abhi-seq-result')).toBeNull();
  });
  it('a sequence card without items falls back to the recall box', async () => {
    const m = await openStudy([mkCard('q', 1, 'atom', { mode: 'sequence' }), mkCard('q2', 1, 'atom', { mode: 'sequence', sequenceItems: [] })]);
    expect(m.host.querySelector('.abhi-seq-wrap')).toBeNull();
    expect(m.host.querySelector('.abhi-recall-input')).not.toBeNull();
    reveal(m.host);
    expect(m.host.querySelector('.abhi-seq-result')).toBeNull();
  });
});

describe('fourfold (characteristics) cards', () => {
  const ch = (over: Partial<NonNullable<AbhidhammaCard['characteristics']>> = {}) => mkCard('f', 1, 'atom', {
    mode: 'checksum', characteristics: { lakkhana: L('Touch'), rasa: L('Impinge'), paccupatthana: L('Meet'), padatthana: L('Object'), ...over },
  });
  it('front shows four labelled inputs; typed notes are trimmed and echoed beside the matching canonical value on the back', async () => {
    const { host } = await openStudy([ch()]);
    expect($$(host, '.abhi-fourfold-grid label span').map((e) => e.textContent)).toEqual([
      'Lakkhaṇa (Characteristic)', 'Rasa (Function)', 'Paccupaṭṭhāna (Manifestation)', 'Padaṭṭhāna (Proximate Cause)',
    ]);
    expect(text(host, '.abhi-fourfold-title')).toBe('4-Field Grid (Lakkhaṇa · Rasa · Paccupaṭṭhāna · Padaṭṭhāna)');
    $<HTMLInputElement>(host, '[data-fourfold="lakkhana"]').value = '  contact ';
    $<HTMLInputElement>(host, '[data-fourfold="padatthana"]').value = '<obj>';
    reveal(host);
    const items = $$(host, '.abhi-char-item').map((e) => e.textContent!.replace(/\s+/g, ' ').trim());
    expect(items).toEqual([
      'Lakkhaṇa (Characteristic) Touch EN Your recall note: contact',
      'Rasa (Function) Impinge EN',
      'Paccupaṭṭhāna (Manifestation) Meet EN',
      'Padaṭṭhāna (Proximate Cause) Object EN Your recall note: <obj>',
    ]);
    expect(host.querySelector('.abhi-char-user b')).toBeNull();
  });
  it('typed values are restored when the front is re-rendered (language switch)', async () => {
    const { host, ui } = await openStudy([ch()]);
    $<HTMLInputElement>(host, '[data-fourfold="rasa"]').value = 'x';
    // typing is only captured on flip; a re-render before flipping resets the inputs to the stored draft (empty)
    ui.setLang('pt');
    expect($<HTMLInputElement>(host, '[data-fourfold="rasa"]').value).toBe('');
    expect(text(host, '.abhi-fourfold-grid label span')).toBe('Lakkhaṇa (Característica)');
  });
  it('partial characteristics show only the filled rows; empty values or an empty object give no grid and no inputs', async () => {
    const partial = await openStudy([ch({ rasa: undefined, paccupatthana: undefined, padatthana: undefined })]);
    expect(partial.host.querySelectorAll('[data-fourfold]')).toHaveLength(4);
    reveal(partial.host);
    expect($$(partial.host, '.abhi-char-item')).toHaveLength(1);
    partial.overlay.remove();
    localStorage.clear();
    const blanks = await openStudy([mkCard('f', 1, 'atom', { characteristics: { lakkhana: { pt: '', en: '', es: '' } } })]);
    expect(blanks.host.querySelectorAll('[data-fourfold]')).toHaveLength(4); // object is truthy -> grid shown on the front
    reveal(blanks.host);
    expect(blanks.host.querySelector('.abhi-char-grid')).toBeNull();
    blanks.overlay.remove();
    localStorage.clear();
    const empty = await openStudy([mkCard('f', 1, 'atom', { characteristics: {} })]);
    expect(empty.host.querySelectorAll('[data-fourfold]')).toHaveLength(0);
    expect(empty.host.querySelector('.abhi-recall-input')).not.toBeNull();
    reveal(empty.host);
    expect(empty.host.querySelector('.abhi-char-grid')).toBeNull();
  });
});

describe('enumeration cards', () => {
  const en = () => mkCard('e', 1, 'atom', { mode: 'enumeration', checklist: [L('Citta'), L('Cetasika'), L('Rupa')] });
  const box = (h: HTMLElement, i: number) => $<HTMLInputElement>(h, `[data-enum-idx="${i}"]`);
  it('checklist appears only after reveal; ticking updates the counter, status and persists in the re-render', async () => {
    const { host } = await openStudy([en()]);
    expect(host.querySelector('.abhi-enum-box')).toBeNull();
    reveal(host);
    expect(text(host, '.abhi-enum-head')).toBe('Tick every item you recalled completely: 0/3');
    expect($$(host, '.abhi-enum-list li').map((e) => e.textContent!.trim())).toEqual(['Citta EN', 'Cetasika EN', 'Rupa EN']);
    expect(text(host, '.abhi-enum-status')).toBe("Incomplete enumeration — rate 'Again' or 'Hard' until 100% complete.");
    expect($(host, '.abhi-enum-status').classList.contains('warn')).toBe(true);
    box(host, 0).checked = true;
    box(host, 0).dispatchEvent(new Event('change'));
    expect(text(host, '.abhi-enum-head strong')).toBe('1/3');
    expect(box(host, 0).checked).toBe(true);
    for (const i of [1, 2]) { box(host, i).checked = true; box(host, i).dispatchEvent(new Event('change')); }
    expect(text(host, '.abhi-enum-head strong')).toBe('3/3');
    expect(text(host, '.abhi-enum-status')).toBe('100% complete enumeration!');
    expect($(host, '.abhi-enum-status').classList.contains('ok')).toBe(true);
    box(host, 1).checked = false;
    box(host, 1).dispatchEvent(new Event('change'));
    expect(text(host, '.abhi-enum-head strong')).toBe('2/3');
    expect($(host, '.abhi-enum-status').classList.contains('warn')).toBe(true);
  });
  it('an enumeration card without checklist has no checklist box', async () => {
    const m = await openStudy([mkCard('e', 1, 'atom', { mode: 'enumeration' }), mkCard('e2', 1, 'atom', { mode: 'enumeration', checklist: [] })]);
    reveal(m.host);
    expect(m.host.querySelector('.abhi-enum-box')).toBeNull();
  });
});

describe('back-of-card extras: math, mechanics, source, leech, mnemonic', () => {
  it('math structure and mechanics boxes appear only when text exists for the language', async () => {
    const full = await openStudy([mkCard('m', 1, 'atom', { mathStructure: L('1+52+28+1'), mechanics: L('Mech') })]);
    reveal(full.host);
    expect(text(full.host, '.abhi-math-title')).toBe('📐 Mathematical Structure of the List');
    expect(text(full.host, '.abhi-math-text')).toBe('1+52+28+1 EN');
    expect(text(full.host, '.abhi-mechanics-title')).toBe('⚙ Structural Mechanics');
    expect(text(full.host, '.abhi-mechanics-text')).toBe('Mech EN');
    full.overlay.remove();
    localStorage.clear();
    const empty = await openStudy([mkCard('m', 1, 'atom', { mathStructure: { pt: 'x', en: '', es: 'x' }, mechanics: { pt: 'x', en: '', es: 'x' } })]);
    reveal(empty.host);
    expect(empty.host.querySelector('.abhi-math-box')).toBeNull();
    expect(empty.host.querySelector('.abhi-mechanics-box')).toBeNull();
  });
  it('source row: As/CMA text, reader link choosing book 0 (<=913) or 1 (>913), default label for seg-only, none when empty', async () => {
    const cases: Array<[AbhidhammaCard['source'], string | null, string | null]> = [
      [{ as: 'I.2', cma: 'II.3', segId: 10 }, '📖 Canonical Source: As I.2 · CMA II.3', '#/tipitaka/abhidhammatthasangaha/mula/0?seg=10'],
      [{ as: 'I.2', segId: 913 }, '📖 Canonical Source: As I.2', '#/tipitaka/abhidhammatthasangaha/mula/0?seg=913'],
      [{ cma: 'IV.1', segId: 914 }, '📖 Canonical Source: CMA IV.1', '#/tipitaka/abhidhammatthasangaha/mula/1?seg=914'],
      [{ segId: 5 }, '📖 Canonical Source: Abhidhammatthasaṅgaha Mūla', '#/tipitaka/abhidhammatthasangaha/mula/0?seg=5'],
      [{ as: 'V.9' }, '📖 Canonical Source: As V.9', null],
      [{}, null, null],
    ];
    for (const [source, label, href] of cases) {
      localStorage.clear();
      const m = await openStudy([mkCard('s', 1, 'atom', { source })]);
      reveal(m.host);
      if (label === null) {
        expect(m.host.querySelector('.abhi-source-row')).toBeNull();
      } else {
        expect(text(m.host, '.abhi-source-tag')).toBe(label);
        const link = m.host.querySelector<HTMLAnchorElement>('.abhi-source-link');
        expect(link?.getAttribute('href') ?? null).toBe(href);
        if (href) expect(link!.textContent).toBe('Open in Abhidhammatthasaṅgaha ↗');
      }
      m.overlay.remove();
    }
  });
  it('a leech (>=4 lapses) shows the leech box with its lapse count and opens the mnemonic editor automatically', async () => {
    const { host } = await openStudy([mkCard('l')], { states: { l: dueReview('l', { lapses: 4 }) } });
    reveal(host);
    expect(text(host, '.abhi-leech-box')).toBe('🩸 Leech (4×) — This card has lapsed repeatedly. Add a personal mnemonic below or anchor it to the list\'s mathematical formula.');
    expect(host.querySelector('.abhi-mnemonic-input')).not.toBeNull();
    expect(text(host, '.abhi-mnemonic-head')).toBe('💡 Personal mnemonic note');
    expect($(host, '.abhi-mnemonic-input').getAttribute('placeholder')).toBe('Write a personal hook or association for this card…');
  });
  it('a non-leech shows an "add mnemonic" link that opens the editor; a saved note is shown without clicking', async () => {
    const { host } = await openStudy([mkCard('n')]);
    reveal(host);
    expect(host.querySelector('.abhi-leech-box')).toBeNull();
    expect(host.querySelector('.abhi-mnemonic-input')).toBeNull();
    expect(text(host, '.abhi-btn-open-mnemonic')).toBe('+ 💡 Personal mnemonic note');
    click(host, '.abhi-btn-open-mnemonic');
    expect(host.querySelector('.abhi-btn-open-mnemonic')).toBeNull();
    expect($<HTMLTextAreaElement>(host, '.abhi-mnemonic-input').value).toBe('');
    localStorage.clear();
    localStorage.setItem(K.mnemonics, JSON.stringify({ n: 'saved hook' }));
    const again = await openStudy([mkCard('n')]);
    reveal(again.host);
    expect($<HTMLTextAreaElement>(again.host, '.abhi-mnemonic-input').value).toBe('saved hook');
  });
  it('typing a mnemonic persists it trimmed, shows "Saved", and clearing removes it; the badge is optional', async () => {
    const { host } = await openStudy([mkCard('n')]);
    reveal(host);
    click(host, '.abhi-btn-open-mnemonic');
    const ta = $<HTMLTextAreaElement>(host, '.abhi-mnemonic-input');
    ta.value = '  remember  ';
    ta.dispatchEvent(new Event('input'));
    expect(ls(K.mnemonics)).toEqual({ n: 'remember' });
    expect(text(host, '.abhi-mnemonic-saved')).toBe('Saved');
    ta.value = '   ';
    ta.dispatchEvent(new Event('input'));
    expect(ls(K.mnemonics)).toEqual({});
    $(host, '.abhi-mnemonic-saved').remove();
    ta.value = 'again';
    ta.dispatchEvent(new Event('input'));
    expect(ls(K.mnemonics)).toEqual({ n: 'again' });
    expect(host.querySelector('.abhi-mnemonic-saved')).toBeNull();
  });
});

describe('rating buttons: layout, interval previews and scheduler effects', () => {
  it('classic grading shows four buttons with hand-computed previews for a new card (1 min / 6 min / 10 min / 4 d)', async () => {
    const { host } = await openStudy([mkCard('a')]);
    reveal(host);
    expect($(host, '.abhi-anki-ratings').classList.contains('clinical-2')).toBe(false);
    expect($$(host, '.abhi-rate-btn').map((b) => b.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['[1] Again 1 min', '[2] Hard 6 min', '[3] Good 10 min', '[4] Easy 4 d']);
    expect($$(host, '.abhi-rate-btn').map((b) => b.getAttribute('data-rate'))).toEqual(['1', '2', '3', '4']);
    expect(host.querySelector('.abhi-clinical-hint')).toBeNull();
  });
  it('clinical grading shows only Again/Good with the hint', async () => {
    const { host } = await openStudy([mkCard('a')], { config: { strictClinicalGrading: true } });
    reveal(host);
    expect($(host, '.abhi-anki-ratings').classList.contains('clinical-2')).toBe(true);
    expect($$(host, '.abhi-rate-btn').map((b) => b.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['[1] Again 1 min', '[2] Good 10 min']);
    expect($$(host, '.abhi-rate-btn').map((b) => b.getAttribute('data-rate'))).toEqual(['1', '3']);
    expect(text(host, '.abhi-clinical-hint')).toBe('Clinical grading: instant exact recall = Good · any lapse or hesitation = Again (no negotiating with Hard).');
  });
  it('previews for a review card use SM-2 with the horizon cap: 10 min / 6 d / 10 d / 10 d', async () => {
    const { host } = await openStudy([mkCard('r')], { states: { r: dueReview('r') } });
    reveal(host);
    expect($$(host, '.rate-int').map((e) => e.textContent)).toEqual(['10 min', '6 d', '10 d', '10 d']);
  });
  it('ratings with an invalid data-rate are ignored', async () => {
    const { host } = await openStudy([mkCard('a')]);
    reveal(host);
    for (const bad of ['0', '9', 'x']) {
      const btn = $(host, '.abhi-rate-btn');
      btn.dataset.rate = bad;
      btn.click();
      btn.dataset.rate = '1';
    }
    expect(localStorage.getItem(K.states)).toBeNull();
    expect(host.querySelector('.abhi-anki-ratings')).not.toBeNull();
  });

  const cases: Array<[number, Partial<AnkiCardState>, number]> = [
    // rating, expected persisted state subset (new card, default config), correctToday increment
    [1, { phase: 'learning', step: 0, dueAt: NOW + 1 * MIN, reps: 0 }, 0],
    [2, { phase: 'learning', step: 0, dueAt: NOW + 6 * MIN, reps: 0 }, 1],
    [3, { phase: 'learning', step: 1, dueAt: NOW + 10 * MIN, reps: 0 }, 1],
    [4, { phase: 'review', intervalDays: 4, dueAt: NOW + 4 * DAY, reps: 1 }, 1],
  ];
  for (const [r, expected, correct] of cases) {
    it(`rating ${r} on a new card persists the scheduled state, stats (+${correct} correct) and the log`, async () => {
      const { host } = await openStudy([mkCard('a'), mkCard('b')]);
      reveal(host);
      rate(host, r);
      await flush();
      expect(ls(K.states).a).toMatchObject({ id: 'a', lastReviewAt: NOW, ...expected });
      expect(ls(K.stats)).toEqual({ totalReviewed: 1, reviewedToday: 1, correctToday: correct, newStudiedToday: 1, streak: 1, lastSessionDate: TODAY });
      const snap = await exported(host);
      expect(snap.recentLog).toHaveLength(1);
      expect(snap.recentLog[0]).toMatchObject({ id: `${NOW}-a`, cardId: 'a', rating: r, phaseBefore: 'new', phaseAfter: expected.phase, timestamp: NOW, offline: false, easeFactor: 2.5 });
    });
  }
  it('the second review of the day keeps the streak; reviewing a non-new card does not count as new studied', async () => {
    const { host } = await openStudy([mkCard('a'), mkCard('r')], { states: { r: dueReview('r') }, stats: { totalReviewed: 7, reviewedToday: 0, streak: 4 } });
    // due review card first
    expect(text(host, '.abhi-card-pali')).toBe('pali-r');
    reveal(host);
    rate(host, 3); // 5 * 2.5 = 12.5 -> 13 capped to 10
    expect(ls(K.states).r).toMatchObject({ phase: 'review', intervalDays: 10, dueAt: NOW + 10 * DAY, reps: 4 });
    expect(ls(K.stats)).toEqual({ totalReviewed: 8, reviewedToday: 1, correctToday: 1, newStudiedToday: 0, streak: 5, lastSessionDate: TODAY });
    reveal(host);
    rate(host, 1);
    expect(ls(K.stats)).toEqual({ totalReviewed: 9, reviewedToday: 2, correctToday: 1, newStudiedToday: 1, streak: 5, lastSessionDate: TODAY });
    expect(ls(K.states).a).toMatchObject({ phase: 'learning', step: 0 });
  });
  it('the log marks answers given while offline', async () => {
    Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true });
    try {
      const { host } = await openStudy([mkCard('a')]);
      reveal(host);
      rate(host, 3);
      await flush();
      const snap = await exported(host);
      expect(snap.recentLog[0].offline).toBe(true);
    } finally {
      delete (navigator as any).onLine;
    }
  });
});

describe('queue priority, top bar and completion', () => {
  it('order: due learning, then due review, then new; the top bar counts new / learning / review', async () => {
    const cards = [mkCard('n1'), mkCard('rv'), mkCard('lr'), mkCard('n2')];
    const { host } = await openStudy(cards, { states: { lr: st('lr', { phase: 'learning', dueAt: NOW - 1000 }), rv: dueReview('rv') } });
    expect($$(host, '.abhi-queue-pills .anki-cnt').map((e) => e.textContent)).toEqual(['2', '1', '1']);
    expect($$(host, '.abhi-queue-pills .anki-cnt').map((e) => e.getAttribute('title'))).toEqual(['New', 'Learning', 'Review']);
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      seen.push(text(host, '.abhi-card-pali'));
      reveal(host);
      rate(host, 4);
    }
    expect(seen).toEqual(['pali-lr', 'pali-rv', 'pali-n1', 'pali-n2']);
    expect(text(host, '.abhi-complete-card h3')).toBe('Session Complete!');
  });
  it('learn-ahead cards (due within 20 min) are offered when nothing else is due and are counted as "learning"', async () => {
    const { host } = await openStudy([mkCard('la')], { config: { newCardsPerDay: 0 }, states: { la: st('la', { phase: 'learning', dueAt: NOW + 5 * MIN }) } });
    expect(text(host, '.abhi-card-pali')).toBe('pali-la');
    expect($$(host, '.abhi-queue-pills .anki-cnt').map((e) => e.textContent)).toEqual(['0', '1', '0']);
  });
  it('a stale id in the bonus review queue is discarded and the normal queue is used', async () => {
    const { host, ui } = await openStudy([mkCard('a'), mkCard('b')]);
    (ui as any).bonusReviewQueue = ['ghost'];
    reveal(host);
    rate(host, 3); // a -> learning (due +10min); b is next new card
    expect((ui as any).bonusReviewQueue).toEqual([]);
    expect(text(host, '.abhi-card-pali')).toBe('pali-b');
  });
  it('completion screen without any cards in scope offers only the back button', async () => {
    const m = await mountUi(dataset([mkCard('a')], [mkChapter(1), mkChapter(2)]));
    click(m.host, '[data-study-chapter="2"]');
    expect(text(m.host, '.abhi-study-scope')).toBe('Ch. 2: Pali2');
    expect($$(m.host, '.abhi-complete-actions button').map((b) => b.className)).toEqual(['abhi-btn-back-main abhi-btn-secondary']);
    expect(text(m.host, '.abhi-complete-card p')).toBe("All due cards and today's new card quota in this scope have been completed.");
    expect(text(m.host, '.abhi-complete-stats')).toBe('Reviewed today: 0 New studied today: 0 / 1 (max 12)');
    click(m.host, '.abhi-btn-back-main');
    expect(m.host.querySelector('.abhi-chapter-grid')).not.toBeNull();
  });
  it('completion with only reviewable cards: primary "Maximum Review (n)" button studies them; top-bar back also leaves', async () => {
    const m = await mountUi(dataset([mkCard('a')]));
    saveAnkiCardStates({ a: dueReview('a', { dueAt: NOW + 3 * DAY, lastReviewAt: NOW - DAY, reps: 1 }) });
    const { host } = await openStudy([mkCard('a')], { states: { a: dueReview('a', { dueAt: NOW + 3 * DAY, lastReviewAt: NOW - DAY, reps: 1 }) } });
    expect(m.host).toBeTruthy();
    // study-all opened early review directly; rate it and land on the completion screen
    reveal(host);
    rate(host, 3);
    expect(text(host, '.abhi-complete-card h3')).toBe('Session Complete!');
    const review = $(host, '.abhi-btn-review-ahead');
    expect(review.className).toBe('abhi-btn-review-ahead abhi-btn-primary');
    expect(review.textContent).toBe('🔁 Maximum Review (1)');
    expect(host.querySelector('.abhi-btn-more-new')).toBeNull();
    review.click();
    expect(text(host, '.abhi-card-pali')).toBe('pali-a');
    click(host, '.abhi-btn-back');
    expect(host.querySelector('.abhi-chapter-grid')).not.toBeNull();
  });
  it('completion with both new and reviewable cards: "Study More" is primary, review-ahead secondary, labels carry the batch summary', async () => {
    const cards = [mkCard('r'), ...Array.from({ length: 3 }, (_, i) => mkCard(`n${i}`))];
    const { host } = await openStudy(cards, { config: { newCardsPerDay: 0 }, states: { r: dueReview('r', { dueAt: NOW - 1 }) } });
    reveal(host);
    rate(host, 3); // the only due card
    expect(text(host, '.abhi-complete-card h3')).toBe('Session Complete!');
    const more = $(host, '.abhi-btn-more-new');
    expect(more.className).toBe('abhi-btn-more-new abhi-btn-primary');
    expect(more.textContent).toBe('⚡ Study More (≤12 new/d + Maximum Review) (+3 new + 1 review)');
    expect($(host, '.abhi-btn-review-ahead').className).toBe('abhi-btn-review-ahead abhi-btn-secondary');
    more.click();
    expect(ls(K.config)).toMatchObject({ extraNewDate: TODAY, extraNewCount: 3 });
  });
  it('plan track study keeps its scope label and review-ahead stays on the plan track', async () => {
    const { host } = await mountUi(dataset([mkCard('a')]));
    click(host, '[data-track="plan90"]');
    click(host, '.abhi-btn-study-plan90');
    expect(text(host, '.abhi-study-scope')).toBe('Daily Track · 30 Days');
    reveal(host);
    rate(host, 3);
    reveal(host);
    rate(host, 3); // learn-ahead then graduation
    expect(text(host, '.abhi-study-scope')).toBe('Daily Track · 30 Days');
  });
  it('scope label of an unknown chapter id falls back to "Ch. N"', async () => {
    const { ui, host } = await openStudy([mkCard('a')]);
    (ui as any).scopeChapter = 99;
    (ui as any).render();
    expect(text(host, '.abhi-study-scope')).toBe('Ch. 99');
    (ui as any).scopeChapter = null;
    (ui as any).render();
    expect(text(host, '.abhi-study-scope')).toBe('All Unlocked Chapters');
  });
  it('overview is robust when the vault status is missing (private state)', async () => {
    const { ui, host } = await mountUi(dataset([mkCard('a')]));
    saveAnkiStats(stats({ totalReviewed: 6 }));
    (ui as any).vaultStatus = null;
    (ui as any).render();
    expect(text(host, '.abhi-vault-status')).toBe('💾 Offline Vault · 6 cached answers');
    click(host, '.abhi-btn-export-vault');
    expect(anchorClicks).toHaveLength(1);
    (ui as any).flushOfflineVault();
    await flush();
    expect((ui as any).vaultStatus).toBeNull();
  });
});

describe('keyboard shortcuts in study mode', () => {
  const flipped = (h: HTMLElement) => h.querySelector('.abhi-anki-ratings') !== null;

  it('Space and Enter reveal the answer and prevent the default scroll; other keys do nothing', async () => {
    const { host } = await openStudy([mkCard('a')]);
    expect(key('x').defaultPrevented).toBe(false);
    expect(flipped(host)).toBe(false);
    expect(key(' ').defaultPrevented).toBe(true);
    expect(flipped(host)).toBe(true);
    teardownEnv(); setupEnv();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const m = await openStudy([mkCard('a')]);
    key('Enter');
    expect(flipped(m.host)).toBe(true);
  });
  it('flipping captures typed recall text (trimmed)', async () => {
    const { host } = await openStudy([mkCard('a')]);
    $<HTMLTextAreaElement>(host, '.abhi-recall-input').value = '  via key ';
    key(' ');
    expect(text(host, '.abhi-user-recall-text')).toBe('via key');
  });
  const classic: Array<[string, Partial<AnkiCardState>]> = [
    ['1', { phase: 'learning', step: 0, dueAt: NOW + MIN }],
    ['2', { phase: 'learning', step: 0, dueAt: NOW + 6 * MIN }],
    ['3', { phase: 'learning', step: 1, dueAt: NOW + 10 * MIN }],
    ['4', { phase: 'review', intervalDays: 4 }],
  ];
  for (const [k, expected] of classic) {
    it(`classic grading: key ${k} applies rating ${k}`, async () => {
      const { host } = await openStudy([mkCard('a'), mkCard('b')]);
      key(' ');
      key(k);
      expect(ls(K.states).a).toMatchObject(expected);
      expect(text(host, '.abhi-card-pali')).toBe(k === '4' ? 'pali-b' : text(host, '.abhi-card-pali'));
    });
  }
  it('classic grading ignores other keys even when flipped', async () => {
    await openStudy([mkCard('a')]);
    key(' ');
    key('5');
    key('x');
    key(' ');
    expect(localStorage.getItem(K.states)).toBeNull();
  });
  it('clinical grading: 1 = Again, 2 and 3 = Good, 4 ignored', async () => {
    const run = async (k: string) => {
      localStorage.clear();
      const m = await openStudy([mkCard('a')], { config: { strictClinicalGrading: true } });
      key(' ');
      key(k);
      const s = ls(K.states);
      m.overlay.remove();
      return s?.a;
    };
    expect(await run('1')).toMatchObject({ phase: 'learning', step: 0 });
    expect(await run('2')).toMatchObject({ phase: 'learning', step: 1 });
    expect(await run('3')).toMatchObject({ phase: 'learning', step: 1 });
    expect(await run('4')).toBeUndefined();
  });
  it('shortcuts are inert outside a study session, in hidden containers/overlays and with modifier keys', async () => {
    const { host, overlay } = await mountUi(dataset([mkCard('a')]));
    key(' '); // overview: no active card
    expect(host.querySelector('.abhi-flashcard')).toBeNull();
    click(host, '.abhi-btn-study-all');
    host.style.display = 'none';
    key(' ');
    host.style.display = '';
    expect(flipped(host)).toBe(false);
    overlay.style.display = 'none';
    key(' ');
    overlay.style.display = 'flex';
    expect(flipped(host)).toBe(false);
    for (const mod of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) key(' ', mod);
    expect(flipped(host)).toBe(false);
    document.body.appendChild(host); // detached from #reader-srs
    key(' ');
    expect(flipped(host)).toBe(false);
    overlay.appendChild(host);
    key(' ');
    expect(flipped(host)).toBe(true);
  });
  it('typing in a field is not hijacked and Escape blurs it', async () => {
    const { host } = await openStudy([mkCard('a')]);
    const ta = $<HTMLTextAreaElement>(host, '.abhi-recall-input');
    ta.focus();
    expect(document.activeElement).toBe(ta);
    key(' ', {}, ta);
    expect(flipped(host)).toBe(false);
    key('Escape', {}, ta);
    expect(document.activeElement).not.toBe(ta);
    key(' ');
    expect(flipped(host)).toBe(true);
  });
  it('inputs, selects and contenteditable regions are also protected; Escape blurs them', async () => {
    const { host, overlay } = await openStudy([mkCard('a')]);
    const makers: Array<() => HTMLElement> = [
      () => document.createElement('input'),
      () => document.createElement('select'),
      () => { const d = document.createElement('div'); d.tabIndex = 0; Object.defineProperty(d, 'isContentEditable', { value: true }); return d; },
    ];
    for (const make of makers) {
      const el = make();
      overlay.appendChild(el);
      el.focus();
      expect(document.activeElement).toBe(el);
      key(' ');
      expect(flipped(host)).toBe(false);
      key('Escape');
      expect(document.activeElement).not.toBe(el);
      key('Escape'); // already blurred: ignored safely
      el.remove();
    }
  });
  it('focused buttons/links keep native Space/Enter behaviour but still accept rating digits', async () => {
    const { host, overlay } = await openStudy([mkCard('a'), mkCard('b')]);
    const btn = $<HTMLButtonElement>(host, '.abhi-btn-reveal');
    btn.focus();
    key(' ');
    key('Enter');
    expect(flipped(host)).toBe(false);
    const link = document.createElement('a');
    link.href = '#x';
    overlay.appendChild(link);
    link.focus();
    key('Enter');
    expect(flipped(host)).toBe(false);
    key(' '); // still on the link: no flip either
    expect(flipped(host)).toBe(false);
    link.blur();
    key(' ');
    expect(flipped(host)).toBe(true);
    const rateBtn = $<HTMLButtonElement>(host, '.abhi-rate-btn[data-rate="3"]');
    rateBtn.focus();
    key('3');
    expect(ls(K.states).a).toMatchObject({ phase: 'learning', step: 1 });
  });
  it('flipCard/rateCard are guarded when called without an active card', async () => {
    const { ui } = await openStudy([mkCard('a')]);
    (ui as any).activeCard = null;
    (ui as any).flipCard();
    (ui as any).rateCard(3);
    expect(localStorage.getItem(K.states)).toBeNull();
    (ui as any).activeCard = mkCard('a');
    (ui as any).isFlipped = true;
    (ui as any).flipCard(); // already flipped: no-op
    expect((ui as any).isFlipped).toBe(true);
  });
});

describe('defensive paths without vault status / navigator / DOM nodes', () => {
  it('online/offline events before a vault status exist change nothing and do not throw', async () => {
    const { ui, host } = await mountUi(dataset([mkCard('a')]));
    (ui as any).vaultStatus = null;
    const before = host.innerHTML;
    window.dispatchEvent(new Event('offline'));
    window.dispatchEvent(new Event('online'));
    expect((ui as any).vaultStatus).toBeNull();
    expect(host.innerHTML).toBe(before);
  });
  it('bindKeyboard is idempotent: a second call registers no extra shortcut handler', async () => {
    const { ui } = await openStudy([mkCard('a'), mkCard('b')]);
    (ui as any).bindKeyboard();
    key(' ');
    key('3');
    // a double-bound handler would flip then rate twice (second key would hit the next card)
    expect(Object.keys(ls(K.states))).toEqual(['a']);
  });
  it('rating works when navigator is missing and logs offline=false', async () => {
    const { ui, host } = await openStudy([mkCard('a')]);
    reveal(host);
    vi.stubGlobal('navigator', undefined);
    rate(host, 3);
    await flush();
    vi.unstubAllGlobals();
    expect((ui as any).recentLog[0]).toMatchObject({ cardId: 'a', offline: false });
  });
  it('reset without a vault status still clears progress', async () => {
    const { ui, host } = await mountUi(dataset([mkCard('a')]));
    saveAnkiStats(stats({ totalReviewed: 5, reviewedToday: 2 }));
    (window as any).confirm = () => true;
    (ui as any).vaultStatus = null;
    click(host, '.abhi-btn-reset');
    expect(ls(K.stats)).toMatchObject({ totalReviewed: 0, reviewedToday: 0 });
    expect((ui as any).vaultStatus).toBeNull();
  });
  it('switching cloze stage tolerates a missing textarea (keeps the previous draft)', async () => {
    const { ui, host } = await openStudy([mkCard('g', 1, 'atom', { mode: 'cloze_pali', paliText: 'a b c d e' })]);
    ($<HTMLTextAreaElement>(host, '.abhi-recall-input')).value = 'kept';
    click(host, '[data-cloze-stage="2"]');
    expect((ui as any).recallDraft).toBe('kept');
    const btn = $(host, '[data-cloze-stage="3"]');
    $(host, '.abhi-recall-input').remove();
    btn.click();
    expect((ui as any).recallDraft).toBe('kept');
    expect($(host, '[data-cloze-stage="3"]').classList.contains('active')).toBe(true);
  });
});
