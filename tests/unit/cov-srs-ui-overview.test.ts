/**
 * Rigorous behavioural tests for src/abhidhamma-srs/ui.ts — overview screen, plan track, vault tools,
 * offline events and error handling. Expected values are hand-derived from the scheduler rules and UI strings.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { AbhidhammaSrsUI } from '../../src/abhidhamma-srs/ui.js';
import {
  createInitialAnkiCardState, DEFAULT_ANKI_CONFIG, saveAnkiCardStates, saveAnkiConfig, saveAnkiStats,
} from '../../src/abhidhamma-srs/scheduler.js';
import { serializeProgressBackup, buildLocalStorageSnapshot } from '../../src/abhidhamma-srs/offline-store.js';
import { settings } from '../../src/state.js';
import type { AnkiCardState, AnkiConfig, AnkiStats } from '../../src/abhidhamma-srs/types.js';
import {
  $, $$, click, dataset, DAY, flush, FakeBC, K, ls, mkCard, mkChapter, mountUi, NOW, setupEnv, teardownEnv, text, TODAY, key,
} from './cov-srs-ui-helpers.js';

const st = (id: string, over: Partial<AnkiCardState> = {}): AnkiCardState => ({ ...createInitialAnkiCardState(id), ...over });
const stats = (over: Partial<AnkiStats> = {}): AnkiStats => ({ totalReviewed: 0, reviewedToday: 0, correctToday: 0, newStudiedToday: 0, streak: 0, lastSessionDate: TODAY, ...over });
const manual = (over: Partial<AnkiConfig> = {}): AnkiConfig => ({ ...DEFAULT_ANKI_CONFIG, adaptivePace: false, newCardsPerDay: 12, ...over });

beforeEach(setupEnv);
afterEach(teardownEnv);

describe('overview with the real canonical deck (independent source: data/srs/abhidhamma_cards.json)', () => {
  const real = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../data/srs/abhidhamma_cards.json'), 'utf8'));

  it('renders one card per chapter with the exact titles, the total card count and the correct lock states', async () => {
    const { host } = await mountUi(real, 'en');
    const cards = $$(host, '.abhi-chapter-card');
    expect(cards).toHaveLength(real.chapters.length);
    expect(text(host, '.abhi-srs-title')).toBe('Abhidhammatthasaṅgaha — Spaced Repetition (Anki SRS)');
    expect(text(host, '.abhi-srs-subtitle')).toContain(`(${real.cards.length} cards)`);
    expect($$(host, '.abhi-tele-pill strong')[0]!.textContent).toBe(`0/${real.cards.length} (0%)`);

    const isAtom = (c: any) => c.tier === 'atom' && c.axis !== 'recitation';
    let prevUnlocked = true;
    real.chapters.forEach((meta: any, i: number) => {
      const el = cards[i]!;
      expect(el.getAttribute('data-chapter')).toBe(String(meta.chapter));
      expect(text(el, '.abhi-ch-name')).toBe(meta.title.en);
      expect(text(el, '.abhi-ch-sub')).toBe(meta.subtitle.en);
      expect(text(el, '.abhi-ch-pali')).toBe(meta.paliTitle);
      const prevAtoms = i === 0 ? 0 : real.cards.filter((c: any) => c.chapter === real.chapters[i - 1].chapter && isAtom(c)).length;
      const required = i === 0 ? 0 : Math.ceil((prevAtoms * meta.unlockPrevAtomPct) / 100);
      const unlocked = i === 0 ? true : prevUnlocked && required <= 0;
      prevUnlocked = unlocked;
      expect(el.classList.contains(unlocked ? 'unlocked' : 'locked')).toBe(true);
      expect($<HTMLButtonElement>(el, '.abhi-btn-study-ch').disabled).toBe(!unlocked);
    });
  });

  it('studying chapter 0 shows the first unlocked atom of the deck with its exact prompt', async () => {
    const { host } = await mountUi(real, 'en');
    click(host, '[data-study-chapter="0"]');
    const expected = real.cards.find((c: any) => c.chapter === 0 && c.tier === 'atom' && c.axis !== 'recitation' && (c.requires ?? []).length === 0);
    expect(text(host, '.abhi-card-prompt')).toBe(expected.prompt.en);
    expect(text(host, '.abhi-study-scope')).toBe(`Ch. 0: ${real.chapters[0].paliTitle}`);
  });
});

describe('overview rendering for a hand-computed scenario', () => {
  const cards = [
    mkCard('a1'), mkCard('a2'), mkCard('a3'), mkCard('a4'),
    mkCard('s1', 1, 'structure'), mkCard('h1', 1, 'house'), mkCard('r1', 1, 'atom', { axis: 'recitation' }),
    mkCard('b1', 2),
  ];
  const chapters = [mkChapter(1, 0, 50), mkChapter(2, 50, 80)];
  async function mount(lang: 'pt' | 'en' | 'es' = 'en') {
    saveAnkiConfig(manual());
    saveAnkiCardStates({
      a1: st('a1', { phase: 'review', dueAt: NOW + 5 * DAY, lastReviewAt: NOW - DAY, reps: 2 }),
      a2: st('a2', { phase: 'review', dueAt: NOW - 1, lastReviewAt: NOW - 3 * DAY, reps: 3, lapses: 4 }),
    });
    saveAnkiStats(stats({ totalReviewed: 10, reviewedToday: 4, correctToday: 3, streak: 3 }));
    return mountUi(dataset(cards, chapters), lang);
  }

  it('chapter 1: tiers, recitation & leech pills, counters and unlock note', async () => {
    const { host } = await mount();
    const ch1 = $(host, '.abhi-chapter-card[data-chapter="1"]');
    expect(ch1.classList.contains('unlocked')).toBe(true);
    expect(text(ch1, '.abhi-ch-num')).toBe('Ch. 1');
    expect(text(ch1, '.abhi-ch-pali')).toBe('Pali1');
    expect(text(ch1, '.abhi-ch-name')).toBe('Title1 EN');
    expect(text(ch1, '.abhi-ch-sub')).toBe('Sub1 EN');
    expect(text(ch1, '.abhi-ch-status')).toBe('🔓 Unlocked');
    expect($$(ch1, '.abhi-tier-pill').map((p) => p.textContent)).toEqual(['🧱 2/4 (50%)', '🏗 0/1', '🏛 0/1', '🔤 0/1', '🩸 1']);
    expect($(ch1, '.abhi-tier-pill:nth-child(3)').classList.contains('muted')).toBe(false); // house unlocked
    expect($(ch1, '.abhi-ch-progress-fill').getAttribute('style')).toBe('width:29%'); // round(2/7*100)
    expect($$(ch1, '.abhi-ch-counts .anki-cnt').map((e) => e.textContent!.replace(/\s+/g, ' '))).toEqual(['New: 5', 'Learning: 0', 'Review: 1', 'Mastered: 2/7']);
    expect(text(ch1, '.abhi-ch-lock-note')).toBe('🏛 House synthesis unlocked');
    expect($<HTMLButtonElement>(ch1, '.abhi-btn-study-ch').disabled).toBe(false);
  });
  it('chapter 2: unlocked by 2/4 atoms; house still locked (needs 80%) and its pill muted; no recitation/leech pills', async () => {
    const { host } = await mount();
    const ch2 = $(host, '.abhi-chapter-card[data-chapter="2"]');
    expect(ch2.classList.contains('unlocked')).toBe(true);
    expect($$(ch2, '.abhi-tier-pill').map((p) => p.textContent)).toEqual(['🧱 0/1 (0%)', '🏗 0/0', '🏛 0/0']);
    expect($(ch2, '.abhi-tier-pill:nth-child(3)').classList.contains('muted')).toBe(true);
    expect(text(ch2, '.abhi-ch-lock-note')).toBe("🔒 House requires 80% of this chapter's bricks");
    expect($$(ch2, '.abhi-ch-counts .anki-cnt')[0]!.textContent!.replace(/\s+/g, ' ')).toBe('New: 1');
  });
  it('telemetry, filter pills, study-all label, vault bar and limit selector', async () => {
    const { host } = await mount();
    expect($$(host, '.abhi-tele-pill strong').map((e) => e.textContent)).toEqual(['2/8 (25%)', '1', '9999 (Max)', '75%', '3d', '1']);
    expect(text(host, '.abhi-tele-leech')).toContain('Leeches:');
    expect(text(host, '[data-filter="leeches"]')).toBe('🩸 Leeches (1)');
    // queue: 1 due review (a2) + 6 unlocked new (a3,a4,s1,h1,r1,b1) under the manual 12/day quota
    expect(text(host, '.abhi-btn-study-all')).toBe('🧠 Study All Unlocked (7)');
    expect($<HTMLButtonElement>(host, '.abhi-btn-study-all').disabled).toBe(false);
    expect(text(host, '.abhi-vault-status')).toBe('💾 Offline Vault · 10 cached answers');
    const sel = $<HTMLSelectElement>(host, '.abhi-limit-select');
    expect([...sel.options].map((o) => o.value)).toEqual(['auto-30', 'auto-60', 'auto-90', '0', '4', '6', '8', '10', '12']);
    expect([...sel.options].map((o) => o.textContent)).toEqual(['Auto · 30d (1/d)', 'Auto · 60d (1/d)', 'Auto · 90d (1/d)', '0 (Review only)', '4', '6', '8', '10', '12 (max)']);
    expect(sel.value).toBe('12'); // manual mode, 12/day selected
    expect(text(host, '.abhi-limit-label span')).toBe('New/day (max 12):');
    expect($(host, '.abhi-btn-clinical-toggle').getAttribute('aria-pressed')).toBe('true');
    expect(text(host, '.abhi-btn-clinical-toggle')).toBe('🎯 Clinical Grading (Again / Good)');
    expect(text(host, '.abhi-tier-legend')).toBe('🧱 Bricks (units) → 🏗 Structures, Checksums & Confusables → 🏛 House (syntheses)');
    expect($$(host, '.abhi-track-tab').map((b) => b.textContent)).toEqual(['📚 By Chapters', '📅 30-Day Track']);
    expect($(host, '.abhi-track-tab[data-track="chapters"]').classList.contains('active')).toBe(true);
  });
  it('is fully localized in Portuguese and Spanish', async () => {
    const pt = await mount('pt');
    expect(text(pt.host, '.abhi-srs-title')).toBe('Abhidhammatthasaṅgaha — Repetição Espaçada (Anki SRS)');
    expect(text(pt.host, '.abhi-chapter-card[data-chapter="1"] .abhi-ch-name')).toBe('Title1 PT');
    expect(text(pt.host, '.abhi-btn-study-all')).toBe('🧠 Estudar Todos Desbloqueados (7)');
    expect(text(pt.host, '.abhi-ch-status')).toBe('🔓 Desbloqueado');
    pt.overlay.remove();
    const es = await mount('es');
    expect(text(es.host, '.abhi-srs-title')).toBe('Abhidhammatthasaṅgaha — Repetición Espaciada (Anki SRS)');
    expect(text(es.host, '.abhi-btn-study-all')).toBe('🧠 Estudiar Todos Desbloqueados (7)');
    expect(text(es.host, '[data-filter="leeches"]')).toBe('🩸 Sanguijuelas (1)');
  });
  it('a locked chapter explains exactly how many bricks are missing and disables study', async () => {
    saveAnkiConfig(manual());
    saveAnkiCardStates({ a1: st('a1', { phase: 'review', dueAt: NOW + DAY, lastReviewAt: NOW - DAY }) });
    const { host } = await mountUi(dataset(cards, chapters));
    const ch2 = $(host, '.abhi-chapter-card[data-chapter="2"]');
    expect(ch2.classList.contains('locked')).toBe(true);
    expect(text(ch2, '.abhi-ch-status')).toBe('🔒 Locked');
    // required = ceil(4 * 50 / 100) = 2 ; memorized 1 -> 1 missing
    expect(text(ch2, '.abhi-ch-lock-note')).toBe('🔒 Requires ≥ 50% of Ch. 1 (missing 1 bricks)');
    expect($<HTMLButtonElement>(ch2, '.abhi-btn-study-ch').disabled).toBe(true);
    expect($$(ch2, '.abhi-ch-counts .anki-cnt')[0]!.textContent!.replace(/\s+/g, ' ')).toBe('New: 0');
  });
  it('a locked chapter refers to the previous chapter number in its lock text', async () => {
    const { host } = await mountUi(dataset([mkCard('x', 0), mkCard('y', 1)], [mkChapter(0, 0, 50), mkChapter(1, 100, 50)]));
    expect(text(host, '.abhi-chapter-card[data-chapter="1"] .abhi-ch-lock-note')).toBe('🔒 Requires ≥ 100% of Ch. 0 (missing 1 bricks)');
  });
});

describe('study-all button: label variants and routing', () => {
  it('empty deck: button disabled, plain "Maximum Review" label, 0% global progress', async () => {
    const { host } = await mountUi(dataset([]));
    const btn = $<HTMLButtonElement>(host, '.abhi-btn-study-all');
    expect(btn.disabled).toBe(true);
    expect(btn.textContent!.trim()).toBe('🔁 Maximum Review');
    expect($$(host, '.abhi-tele-pill strong')[0]!.textContent).toBe('0/0 (0%)');
  });
  it('only reviewed-not-due cards: enabled "Maximum Review (n)" without a new-card bonus; click studies early reviews', async () => {
    saveAnkiConfig(manual());
    saveAnkiCardStates({ r1: st('r1', { phase: 'review', dueAt: NOW + 4 * DAY, lastReviewAt: NOW - DAY, reps: 1 }) });
    const { host } = await mountUi(dataset([mkCard('r1')]));
    const btn = $<HTMLButtonElement>(host, '.abhi-btn-study-all');
    expect(btn.disabled).toBe(false);
    expect(btn.textContent!.trim()).toBe('🔁 Maximum Review (1)');
    btn.click();
    expect(text(host, '.abhi-card-pali')).toBe('pali-r1'); // early review of the only card
    expect($$(host, '.abhi-queue-pills .anki-cnt').map((e) => e.textContent)).toEqual(['0', '0', '1']); // new, learning, review(bonus)
    expect(ls(K.config).extraNewCount).toBe(0); // no new cards were unlocked
  });
  it('quota exhausted but new/review cards exist: extra-batch flow (+6 new, early reviews first), config records the extra', async () => {
    const rv1 = 'rv1', rv2 = 'rv2';
    const cards = [mkCard(rv1), mkCard(rv2), ...Array.from({ length: 8 }, (_, i) => mkCard(`n${i + 1}`))];
    saveAnkiConfig(manual({ newCardsPerDay: 0, strictClinicalGrading: false }));
    saveAnkiCardStates({
      rv1: st(rv1, { phase: 'review', dueAt: NOW + 3 * DAY, lastReviewAt: NOW - DAY, reps: 1, intervalDays: 3 }),
      rv2: st(rv2, { phase: 'review', dueAt: NOW + 1 * DAY, lastReviewAt: NOW - DAY, reps: 1, intervalDays: 3 }),
    });
    const { host } = await mountUi(dataset(cards));
    const btn = $<HTMLButtonElement>(host, '.abhi-btn-study-all');
    // unlockedNew 8, studied 2, fragile 0 -> extraNew = min(8, 12, 6) = 6 ; earlyReviews = 2
    expect(btn.textContent!.trim()).toBe('⚡ Dose Done · Study More (+6 new + 2 review)');
    btn.click();
    expect(ls(K.config)).toMatchObject({ extraNewDate: TODAY, extraNewCount: 6 });
    // priority: early reviews first (lowest fragility score first: rv2 due sooner), then new cards in deck order
    const seen: string[] = [];
    const topBar = () => $$(host, '.abhi-queue-pills .anki-cnt').map((e) => e.textContent);
    expect(topBar()).toEqual(['6', '0', '2']);
    for (let i = 0; i < 8; i++) {
      seen.push(text(host, '.abhi-card-pali'));
      click(host, '.abhi-btn-reveal');
      click(host, '.abhi-rate-btn[data-rate="4"]'); // Easy graduates new cards, so no learn-ahead cards remain
    }
    expect(seen).toEqual(['pali-rv2', 'pali-rv1', 'pali-n1', 'pali-n2', 'pali-n3', 'pali-n4', 'pali-n5', 'pali-n6']);
    // completion: 6 new studied of a quota of 6 (0 manual + 6 extra)
    expect(text(host, '.abhi-complete-card h3')).toBe('Session Complete!');
    expect(text(host, '.abhi-complete-stats')).toBe('Reviewed today: 8 New studied today: 6 / 6 (max 12)');
    // a second extra batch the same day accumulates: 6 + min(2 unlocked left, remaining cap 6, 6) = 8
    const more = $(host, '.abhi-btn-more-new');
    expect(more.textContent).toContain('⚡ Study More (≤12 new/d + Maximum Review) (+2 new + 8 review)');
    more.click();
    expect(ls(K.config)).toMatchObject({ extraNewDate: TODAY, extraNewCount: 8 });
  });
  it('a stale extra-count from yesterday restarts at the new batch size', async () => {
    const cards = Array.from({ length: 10 }, (_, i) => mkCard(`n${i}`));
    saveAnkiConfig(manual({ newCardsPerDay: 0, extraNewDate: '2026-06-14', extraNewCount: 9 }));
    const { host } = await mountUi(dataset(cards));
    // quota: yesterday's extra is ignored -> 0 ; extra batch = min(10, 12, 6) = 6
    expect(text(host, '.abhi-btn-study-all')).toBe('⚡ Dose Done · Study More (+6 new)');
    click(host, '.abhi-btn-study-all');
    expect(ls(K.config)).toMatchObject({ extraNewDate: TODAY, extraNewCount: 6 });
  });
  it('with 12 new cards studied today the extra batch is review-only (no extraNew) and cannot add new cards', async () => {
    const cards = [mkCard('r'), mkCard('n')];
    saveAnkiConfig(manual({ newCardsPerDay: 0 }));
    saveAnkiStats(stats({ newStudiedToday: 12, reviewedToday: 12, totalReviewed: 12 }));
    saveAnkiCardStates({ r: st('r', { phase: 'review', dueAt: NOW + 2 * DAY, lastReviewAt: NOW - DAY, reps: 1 }) });
    const { host } = await mountUi(dataset(cards));
    expect(text(host, '.abhi-btn-study-all')).toBe('🔁 Maximum Review (1)');
    click(host, '.abhi-btn-study-all');
    expect(ls(K.config).extraNewCount).toBe(0);
    expect(text(host, '.abhi-card-pali')).toBe('pali-r');
  });
});

describe('plan track (30/60/90 days)', () => {
  const big = () => dataset(Array.from({ length: 300 }, (_, i) => mkCard(`n${i}`)));
  const stat = (host: HTMLElement) => $$(host, '.abhi-plan90-stat').map((e) => e.textContent!.replace(/\s+/g, ' ').trim());

  it('shows the 30-day plan with exact figures for 300 unstudied cards', async () => {
    const { host } = await mountUi(big());
    click(host, '[data-track="plan90"]');
    expect($(host, '.abhi-track-tab[data-track="plan90"]').classList.contains('active')).toBe(true);
    expect(host.querySelector('.abhi-chapter-grid')).toBeNull();
    expect(text(host, '.abhi-plan90-title')).toBe('📅 Structured Plan — 30 Days');
    expect(text(host, '.abhi-plan90-phase')).toBe('Building Phase (New ≤12/d + Maximum Review)');
    expect($(host, '.abhi-plan90-phase').classList.contains('consolidate')).toBe(false);
    // daily quota = ceil(300 / 30) = 10 ; dose = 10 new, 0 review
    expect(stat(host)).toEqual(['Day 1 / 30', 'Days left 30d', 'New/day (max 12) 10 new/d', 'Max reviews/day 9999 (cap ≤10d)', "Today's remaining dose 0 review + 10 new", 'Remaining new cards 300 / 300']);
    expect(text(host, '.abhi-plan-protocol')).toBe('Active protocol: strict 12 new/day cap · unlimited review queue (9999/day, clear daily) · max review interval 10d.');
    expect(text(host, '.abhi-btn-study-plan90')).toBe("🧠 Study Today's Dose (10)");
    expect(text(host, '.abhi-btn-restart-plan90')).toBe('↺ Restart 30-day clock from today');
    expect(host.querySelector('.abhi-btn-review-ahead-plan90')).toBeNull();
    expect($(host, '.abhi-ch-progress-fill').getAttribute('style')).toBe('width:0%');
  });
  it('horizon buttons show per-horizon quotas / interval caps / reserve and mark the active one', async () => {
    const { host } = await mountUi(big());
    click(host, '[data-track="plan90"]');
    const btns = $$(host, '.abhi-horizon-btn');
    // 30d: ceil(300/30)=10 ; 60d: ceil(300/(60-6))=6 ; 90d: ceil(300/(90-12))=4
    expect(btns.map((b) => b.textContent!.replace(/\s+/g, ' ').trim())).toEqual([
      '30 days 10 new/d · rev. ≤10d',
      '60 days 6 new/d · rev. ≤15d · +6d review-only',
      '90 days 4 new/d · rev. ≤21d · +12d review-only',
    ]);
    expect(btns.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false']);
    expect(btns.map((b) => b.classList.contains('active'))).toEqual([true, false, false]);
    expect($(host, '.abhi-horizon-bar').getAttribute('aria-label')).toBe('Choose memorization track duration');
  });
  it('choosing 60 days persists target=now+60d, interval cap 15, and updates every figure', async () => {
    const { host } = await mountUi(big());
    click(host, '[data-track="plan90"]');
    click(host, '[data-horizon="60"]');
    expect(ls(K.config)).toMatchObject({ adaptivePace: true, paceHorizonDays: 60, paceTargetMs: NOW + 60 * DAY, maxIntervalDays: 15 });
    expect(text(host, '.abhi-plan90-title')).toBe('📅 Structured Plan — 60 Days');
    expect($$(host, '.abhi-track-tab').map((b) => b.textContent)).toEqual(['📚 By Chapters', '📅 60-Day Track']);
    expect(stat(host).slice(0, 4)).toEqual(['Day 1 / 60', 'Days left 60d', 'New/day (max 12) 6 new/d', 'Max reviews/day 9999 (cap ≤15d)']);
    expect($$(host, '.abhi-horizon-btn').map((b) => b.classList.contains('active'))).toEqual([false, true, false]);
    click(host, '[data-horizon="90"]');
    expect(ls(K.config)).toMatchObject({ paceHorizonDays: 90, paceTargetMs: NOW + 90 * DAY, maxIntervalDays: 21 });
    click(host, '[data-horizon="30"]');
    expect(ls(K.config)).toMatchObject({ paceHorizonDays: 30, paceTargetMs: NOW + 30 * DAY, maxIntervalDays: 10 });
  });
  it('ignores a horizon button carrying an invalid value', async () => {
    const { host } = await mountUi(big());
    click(host, '[data-track="plan90"]');
    const before = localStorage.getItem(K.config);
    const btn = $(host, '[data-horizon="60"]');
    btn.dataset.horizon = '45';
    btn.click();
    expect(localStorage.getItem(K.config)).toBe(before);
    expect(text(host, '.abhi-plan90-title')).toBe('📅 Structured Plan — 30 Days');
  });
  it('restart clock: cancel keeps the target; confirm resets it to now+horizon; missing confirm() proceeds', async () => {
    const { host } = await mountUi(big());
    click(host, '[data-track="plan90"]');
    click(host, '[data-horizon="60"]');
    vi.setSystemTime(NOW + 5 * DAY);
    const confirmFn = vi.fn(() => false);
    (window as any).confirm = confirmFn;
    click(host, '.abhi-btn-restart-plan90');
    expect(confirmFn).toHaveBeenCalledWith('Reset the 60-day start date to today (keeping all memorized cards)?');
    expect(ls(K.config).paceTargetMs).toBe(NOW + 60 * DAY);
    confirmFn.mockReturnValue(true);
    click(host, '.abhi-btn-restart-plan90');
    expect(ls(K.config).paceTargetMs).toBe(NOW + 65 * DAY);
    vi.setSystemTime(NOW + 6 * DAY);
    (window as any).confirm = undefined;
    click(host, '.abhi-btn-restart-plan90');
    expect(ls(K.config).paceTargetMs).toBe(NOW + 66 * DAY);
  });
  it('enters the consolidation phase inside the reserve window and when no new cards remain', async () => {
    saveAnkiConfig({ ...DEFAULT_ANKI_CONFIG, paceHorizonDays: 60, maxIntervalDays: 15, adaptivePace: true, paceTargetMs: NOW + 5 * DAY });
    const { host } = await mountUi(big());
    click(host, '[data-track="plan90"]');
    expect(text(host, '.abhi-plan90-phase')).toBe('Final Consolidation Phase (100% Review)');
    expect($(host, '.abhi-plan90-phase').classList.contains('consolidate')).toBe(true);
    expect(stat(host).slice(0, 2)).toEqual(['Day 56 / 60', 'Days left 5d']);
  });
  it('plan buttons: dose study, review-ahead (shown only when reviewable) and empty-dose label', async () => {
    saveAnkiConfig({ ...DEFAULT_ANKI_CONFIG, adaptivePace: true, paceTargetMs: NOW + 30 * DAY });
    saveAnkiCardStates({ r: st('r', { phase: 'review', dueAt: NOW + 3 * DAY, lastReviewAt: NOW - DAY, reps: 1 }) });
    const { host } = await mountUi(dataset([mkCard('r')]));
    click(host, '[data-track="plan90"]');
    // nothing due, no new cards -> primary label becomes "Maximum Review (1)"; secondary review-ahead exists
    expect(text(host, '.abhi-btn-study-plan90')).toBe('🔁 Maximum Review (1)');
    expect(text(host, '.abhi-btn-review-ahead-plan90')).toBe('🔁 Maximum Review (1)');
    click(host, '.abhi-btn-review-ahead-plan90');
    expect(text(host, '.abhi-card-pali')).toBe('pali-r');
    expect(text(host, '.abhi-study-scope')).toBe('Daily Track · 30 Days');
  });
  it('dose button studies the track dose (config forced adaptive) and falls back to the extra batch when the dose is empty', async () => {
    const { host } = await mountUi(dataset([mkCard('a'), mkCard('b')]));
    click(host, '[data-track="plan90"]');
    click(host, '.abhi-btn-study-plan90');
    expect(text(host, '.abhi-study-scope')).toBe('Daily Track · 30 Days');
    expect(text(host, '.abhi-card-pali')).toBe('pali-a'); // quota ceil(2/30)=1 new card

    saveAnkiConfig({ ...DEFAULT_ANKI_CONFIG, adaptivePace: true, paceTargetMs: NOW + 30 * DAY });
    saveAnkiStats(stats({ newStudiedToday: 1, reviewedToday: 1, totalReviewed: 1 }));
    saveAnkiCardStates({ a: st('a', { phase: 'review', dueAt: NOW + 3 * DAY, lastReviewAt: NOW - DAY, reps: 1 }) });
    const second = await mountUi(dataset([mkCard('a'), mkCard('b')]));
    click(second.host, '[data-track="plan90"]');
    expect(text(second.host, '.abhi-btn-study-plan90')).toBe('⚡ Dose Done · Study More (+1 new + 1 review)');
    click(second.host, '.abhi-btn-study-plan90');
    expect(text(second.host, '.abhi-study-scope')).toBe('Daily Track · 30 Days');
    expect(ls(K.config)).toMatchObject({ extraNewDate: TODAY, extraNewCount: 1 });
  });
  it('unknown track values fall back to the chapters tab', async () => {
    const { host } = await mountUi(big());
    click(host, '[data-track="plan90"]');
    const tab = $(host, '.abhi-track-tab[data-track="chapters"]');
    tab.dataset.track = 'weird';
    tab.click();
    expect($(host, '.abhi-track-tab[data-track="chapters"]').classList.contains('active')).toBe(true);
  });
});

describe('controls: clinical toggle, limit selector, filters', () => {
  it('clinical toggle flips strictClinicalGrading, persists and relabels', async () => {
    const { host } = await mountUi(dataset([mkCard('a')]));
    click(host, '.abhi-btn-clinical-toggle');
    expect(ls(K.config).strictClinicalGrading).toBe(false);
    expect(text(host, '.abhi-btn-clinical-toggle')).toBe('🎛 Classic Anki (4 buttons)');
    expect($(host, '.abhi-btn-clinical-toggle').getAttribute('aria-pressed')).toBe('false');
    expect($(host, '.abhi-btn-clinical-toggle').classList.contains('active')).toBe(false);
    click(host, '.abhi-btn-clinical-toggle');
    expect(ls(K.config).strictClinicalGrading).toBe(true);
  });
  it('limit selector: auto-N selects the horizon; invalid auto value keeps the current horizon', async () => {
    const { host } = await mountUi(dataset(Array.from({ length: 100 }, (_, i) => mkCard(`n${i}`))));
    const choose = (v: string, withOption = false) => {
      const sel = $<HTMLSelectElement>(host, '.abhi-limit-select');
      if (withOption) { const o = document.createElement('option'); o.value = v; sel.appendChild(o); }
      sel.value = v;
      sel.dispatchEvent(new Event('change'));
    };
    choose('auto-90');
    expect(ls(K.config)).toMatchObject({ adaptivePace: true, paceHorizonDays: 90, paceTargetMs: NOW + 90 * DAY });
    expect($<HTMLSelectElement>(host, '.abhi-limit-select').value).toBe('auto-90');
    choose('auto-60');
    expect(ls(K.config)).toMatchObject({ paceHorizonDays: 60, paceTargetMs: NOW + 60 * DAY });
    choose('auto-45', true);
    expect(ls(K.config)).toMatchObject({ paceHorizonDays: 60 }); // 45 invalid -> keeps 60
    choose('auto-', true);
    expect(ls(K.config)).toMatchObject({ paceHorizonDays: 60 });
  });
  it('limit selector: fixed values switch to manual mode, are clamped to [0,12]; garbage is ignored', async () => {
    const { host } = await mountUi(dataset(Array.from({ length: 100 }, (_, i) => mkCard(`n${i}`))));
    const choose = (v: string, withOption = false) => {
      const sel = $<HTMLSelectElement>(host, '.abhi-limit-select');
      if (withOption) { const o = document.createElement('option'); o.value = v; sel.appendChild(o); }
      sel.value = v;
      sel.dispatchEvent(new Event('change'));
    };
    choose('8');
    expect(ls(K.config)).toMatchObject({ adaptivePace: false, newCardsPerDay: 8 });
    expect(text(host, '.abhi-btn-study-all')).toBe('🧠 Study All Unlocked (8)');
    expect($<HTMLSelectElement>(host, '.abhi-limit-select').value).toBe('8');
    choose('99', true);
    expect(ls(K.config).newCardsPerDay).toBe(12);
    choose('-3', true);
    expect(ls(K.config).newCardsPerDay).toBe(0);
    expect(text(host, '.abhi-limit-select option[value="0"]')).toBe('0 (Review only)');
    const before = localStorage.getItem(K.config);
    choose('abc', true);
    expect(localStorage.getItem(K.config)).toBe(before);
  });
  it('limit selector keeps an unusual stored newCardsPerDay as an extra preset option', async () => {
    saveAnkiConfig(manual({ newCardsPerDay: 5 }));
    const { host } = await mountUi(dataset([mkCard('a')]));
    const sel = $<HTMLSelectElement>(host, '.abhi-limit-select');
    expect([...sel.options].map((o) => o.value).slice(3)).toEqual(['0', '4', '5', '6', '8', '10', '12']);
    expect(sel.value).toBe('5');
  });
  it('the leech filter pill starts a leech-only session and "back" returns to a normal overview', async () => {
    saveAnkiConfig(manual());
    saveAnkiCardStates({
      l1: st('l1', { phase: 'review', lapses: 5, dueAt: NOW + 9 * DAY, lastReviewAt: NOW - DAY, reps: 2 }),
      ok: st('ok', { phase: 'review', lapses: 0, dueAt: NOW - 1, lastReviewAt: NOW - DAY, reps: 2 }),
    });
    const { host } = await mountUi(dataset([mkCard('l1'), mkCard('ok')]));
    click(host, '[data-filter="leeches"]');
    expect(text(host, '.abhi-study-scope')).toBe('🩸 Leeches');
    expect(text(host, '.abhi-card-pali')).toBe('pali-l1'); // not due, but reviewable immediately in leech mode
    click(host, '.abhi-btn-back');
    expect(host.querySelector('.abhi-chapter-grid')).not.toBeNull();
    expect(text(host, '.abhi-btn-study-all')).toBe('🧠 Study All Unlocked (1)'); // filter back to "all": only 'ok' is due
  });
  it('a non-leech filter value just re-renders with that filter applied to the queue counts', async () => {
    const cards = [mkCard('c1'), mkCard('c2'), mkCard('rec', 1, 'atom', { axis: 'recitation' })];
    saveAnkiCardStates({ lx: st('lx', { lapses: 5 }) });
    saveAnkiConfig(manual());
    const { host } = await mountUi(dataset([...cards, mkCard('lx')]));
    expect(text(host, '.abhi-btn-study-all')).toBe('🧠 Study All Unlocked (4)'); // c1,c2,rec and lx (phase new, so unlocked new)
    const pill = $(host, '[data-filter="leeches"]');
    pill.dataset.filter = 'concepts';
    pill.click();
    // concepts filter excludes recitation: c1, c2, lx remain
    expect(text(host, '.abhi-btn-study-all')).toBe('🧠 Study All Unlocked (3)');
    const pill2 = $(host, '[data-filter="leeches"]');
    pill2.dataset.filter = 'recitation';
    pill2.click();
    expect(text(host, '.abhi-btn-study-all')).toBe('🧠 Study All Unlocked (1)');
  });
  it('a leech filter in memory is reset to "all" automatically once no leeches remain', async () => {
    saveAnkiConfig(manual());
    saveAnkiCardStates({ l1: st('l1', { phase: 'review', lapses: 5, dueAt: NOW + DAY, lastReviewAt: NOW - DAY, reps: 1 }) });
    const { ui, host } = await mountUi(dataset([mkCard('l1'), mkCard('n')]));
    (ui as any).filterMode = 'leeches';
    (ui as any).render();
    expect((ui as any).filterMode).toBe('leeches');
    // repair the leech and re-render: filter falls back to all
    (ui as any).states = { l1: st('l1', { phase: 'review', lapses: 0, dueAt: NOW + DAY, lastReviewAt: NOW - DAY, reps: 1 }) };
    (ui as any).render();
    expect((ui as any).filterMode).toBe('all');
    expect(host.querySelector('[data-filter="leeches"]')).toBeNull();
  });
  it('chapter study buttons start that chapter only; NaN chapter ids are ignored', async () => {
    const { host } = await mountUi(dataset([mkCard('a'), mkCard('b', 2)], [mkChapter(1), mkChapter(2)]));
    const btn = $(host, '[data-study-chapter="2"]');
    btn.removeAttribute('disabled');
    btn.dataset.studyChapter = 'abc';
    btn.click();
    expect(host.querySelector('.abhi-flashcard')).toBeNull();
    btn.dataset.studyChapter = '2';
    btn.click();
    expect(text(host, '.abhi-study-scope')).toBe('Ch. 2: Pali2');
    expect(text(host, '.abhi-card-pali')).toBe('pali-b');
  });
});

describe('vault tools: export, import, reset', () => {
  const anchorClicks: Array<{ download: string; href: string }> = [];
  beforeEach(() => {
    anchorClicks.length = 0;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      anchorClicks.push({ download: this.download, href: this.href });
    });
  });
  const seed = () => {
    saveAnkiConfig(manual());
    saveAnkiCardStates({ a: st('a', { phase: 'review', dueAt: NOW + DAY, lastReviewAt: NOW - DAY, reps: 4 }) });
    saveAnkiStats(stats({ totalReviewed: 4, reviewedToday: 1, correctToday: 1, streak: 2 }));
  };

  it('export downloads a dated .json backup of the current snapshot and revokes the object URL after 1s', async () => {
    seed();
    const { host } = await mountUi(dataset([mkCard('a'), mkCard('b')]));
    click(host, '.abhi-btn-export-vault');
    expect(anchorClicks).toEqual([{ download: `abhidhamma-anki-backup-${new Date(NOW).toISOString().slice(0, 10)}.json`, href: 'blob:mock' }]);
    const blob = (URL.createObjectURL as any).mock.calls[0][0] as Blob;
    expect(blob.type).toBe('application/json;charset=utf-8');
    const body = JSON.parse(await blob.text());
    expect(body).toMatchObject({ schemaVersion: 1, states: { a: { reps: 4 } }, stats: { totalReviewed: 4 } });
    expect(document.querySelector('a[download]')).toBeNull(); // temporary anchor removed
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock');
  });
  it('the import button opens the hidden file picker', async () => {
    const { host } = await mountUi(dataset([mkCard('a')]));
    const spy = vi.spyOn(HTMLInputElement.prototype, 'click');
    click(host, '.abhi-btn-import-vault');
    expect(spy.mock.contexts[0]).toBe($(host, '.abhi-vault-file-input'));
    expect($(host, '.abhi-vault-file-input').getAttribute('accept')).toBe('application/json,.json');
  });
  const pick = async (host: HTMLElement, content: string | null) => {
    const input = $<HTMLInputElement>(host, '.abhi-vault-file-input');
    Object.defineProperty(input, 'files', { value: content === null ? [] : [{ text: async () => content }], configurable: true });
    input.dispatchEvent(new Event('change'));
    await flush();
  };
  it('importing a valid backup merges it (newest answer wins), saves it, shows the OK notice and the new counts', async () => {
    seed();
    const { host } = await mountUi(dataset([mkCard('a'), mkCard('b')]));
    const incoming = {
      schemaVersion: 1, updatedAt: NOW, states: { b: st('b', { phase: 'review', reps: 9, dueAt: NOW + DAY, lastReviewAt: NOW }), a: st('a', { phase: 'review', reps: 1, lastReviewAt: 1 }) },
      stats: stats({ totalReviewed: 50 }), config: manual(), mnemonics: { b: 'hook' }, reviewLogCount: 50, recentLog: [],
    };
    await pick(host, JSON.stringify(incoming));
    expect(text(host, '.abhi-vault-notice')).toBe('Progress merged and saved to the offline vault!');
    const stored = ls(K.states);
    expect(stored.a.reps).toBe(4); // local answer (lastReviewAt NOW-1d) is newer than the imported lastReviewAt 1
    expect(stored.b.reps).toBe(9);
    expect(ls(K.mnemonics)).toEqual({ b: 'hook' });
    expect($$(host, '.abhi-tele-pill strong')[0]!.textContent).toBe('2/2 (100%)');
    expect($<HTMLInputElement>(host, '.abhi-vault-file-input').value).toBe('');
    expect(text(host, '.abhi-vault-status')).toBe('💾 Offline Vault · 50 cached answers');
  });
  it('importing an invalid file shows the error notice and changes nothing', async () => {
    seed();
    const { host } = await mountUi(dataset([mkCard('a')]));
    const before = localStorage.getItem(K.states);
    await pick(host, 'NOT_JSON');
    expect(text(host, '.abhi-vault-notice')).toBe('Invalid backup file.');
    await pick(host, '{"schemaVersion":7}');
    expect(text(host, '.abhi-vault-notice')).toBe('Invalid backup file.');
    expect(localStorage.getItem(K.states)).toBe(before);
  });
  it('selecting no file does nothing', async () => {
    const { host } = await mountUi(dataset([mkCard('a')]));
    await pick(host, null);
    expect(host.querySelector('.abhi-vault-notice')).toBeNull();
  });
  it('the import notice is localized (pt)', async () => {
    const { host } = await mountUi(dataset([mkCard('a')]), 'pt');
    await pick(host, 'x');
    expect(text(host, '.abhi-vault-notice')).toBe('Arquivo de backup inválido.');
  });
  it('reset: cancelled confirm keeps everything; confirmed (or no confirm()) wipes states/stats and the counters', async () => {
    seed();
    const { host } = await mountUi(dataset([mkCard('a')]));
    const confirmFn = vi.fn(() => false);
    (window as any).confirm = confirmFn;
    click(host, '.abhi-btn-reset');
    expect(confirmFn).toHaveBeenCalledWith('Are you sure you want to reset all Abhidhammatthasaṅgaha Anki SRS progress?');
    expect(ls(K.states).a.reps).toBe(4);
    confirmFn.mockReturnValue(true);
    click(host, '.abhi-btn-reset');
    expect(ls(K.states)).toEqual({});
    expect(ls(K.stats)).toEqual({ totalReviewed: 0, reviewedToday: 0, correctToday: 0, newStudiedToday: 0, streak: 0, lastSessionDate: TODAY });
    expect($$(host, '.abhi-tele-pill strong')[0]!.textContent).toBe('0/1 (0%)');
    expect(text(host, '.abhi-vault-status')).toBe('💾 Offline Vault · 0 cached answers');
    // second run without confirm()
    seed();
    const again = await mountUi(dataset([mkCard('a')]));
    (window as any).confirm = undefined;
    click(again.host, '.abhi-btn-reset');
    expect(ls(K.states)).toEqual({});
  });
  it('reset clears a previous vault notice', async () => {
    const { host } = await mountUi(dataset([mkCard('a')]));
    await pick(host, 'x');
    expect(host.querySelector('.abhi-vault-notice')).not.toBeNull();
    (window as any).confirm = () => true;
    click(host, '.abhi-btn-reset');
    expect(host.querySelector('.abhi-vault-notice')).toBeNull();
  });
});

describe('offline events and cross-tab sync', () => {
  it('offline/online events toggle the offline badge on the overview', async () => {
    const { host } = await mountUi(dataset([mkCard('a')]));
    expect(host.querySelector('.abhi-vault-tag.offline')).toBeNull();
    window.dispatchEvent(new Event('offline'));
    expect(text(host, '.abhi-vault-tag.offline')).toBe('📴 Offline Mode');
    window.dispatchEvent(new Event('online'));
    expect(host.querySelector('.abhi-vault-tag.offline')).toBeNull();
  });
  it('the persistent badge appears when storage persistence is granted', async () => {
    Object.defineProperty(navigator, 'storage', { value: { persisted: async () => true }, configurable: true, writable: true });
    const { host } = await mountUi(dataset([mkCard('a')]));
    expect(text(host, '.abhi-vault-tag')).toBe('🔒 Persistent');
    Object.defineProperty(navigator, 'storage', { value: undefined, configurable: true, writable: true });
  });
  it('online/offline events do not re-render a study session', async () => {
    const { host } = await mountUi(dataset([mkCard('a')]));
    click(host, '.abhi-btn-study-all');
    const node = $(host, '.abhi-flashcard');
    window.dispatchEvent(new Event('offline'));
    window.dispatchEvent(new Event('online'));
    expect($(host, '.abhi-flashcard')).toBe(node);
  });
  it('hiding the tab flushes progress to storage (only when there are card states)', async () => {
    saveAnkiConfig(manual());
    const { ui, host } = await mountUi(dataset([mkCard('a')]));
    expect(host).toBeTruthy();
    const flushSpy = vi.spyOn(ui as any, 'flushOfflineVault');
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(flushSpy).not.toHaveBeenCalled(); // no states yet
    (ui as any).states = { a: st('a', { phase: 'review', reps: 3, lastReviewAt: NOW - 10, dueAt: NOW + DAY }) };
    document.dispatchEvent(new Event('visibilitychange'));
    await flush();
    expect(flushSpy).toHaveBeenCalledTimes(1);
    expect(ls(K.states).a.reps).toBe(3);
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(flushSpy).toHaveBeenCalledTimes(1);
  });
  it('a vault-updated message from another tab re-hydrates and re-renders the overview', async () => {
    saveAnkiConfig(manual());
    const { host } = await mountUi(dataset([mkCard('a'), mkCard('b')]));
    expect($$(host, '.abhi-tele-pill strong')[0]!.textContent).toBe('0/2 (0%)');
    const ch = FakeBC.uiChannel()!;
    expect(ch.name).toBe('abhidhamma-anki-vault-sync');
    saveAnkiCardStates({ a: st('a', { phase: 'review', reps: 2, lastReviewAt: NOW - 5, dueAt: NOW + DAY }) });
    saveAnkiStats(stats({ totalReviewed: 2 }));
    ch.listeners.forEach((cb) => cb());
    await flush();
    expect($$(host, '.abhi-tele-pill strong')[0]!.textContent).toBe('1/2 (50%)');
    expect(ch.unref).toHaveBeenCalled();
  });
  it('a sync message during a study session updates data without re-rendering the card', async () => {
    saveAnkiConfig(manual());
    const { host } = await mountUi(dataset([mkCard('a'), mkCard('b')]));
    click(host, '.abhi-btn-study-all');
    const node = $(host, '.abhi-flashcard');
    FakeBC.uiChannel()!.listeners.forEach((cb) => cb());
    await flush();
    expect($(host, '.abhi-flashcard')).toBe(node);
  });
  it('re-initialising closes the previous channel; a missing or throwing BroadcastChannel is tolerated', async () => {
    const first = await mountUi(dataset([mkCard('a')]));
    const ch1 = FakeBC.uiChannel()!;
    expect(first.host).toBeTruthy();
    await mountUi(dataset([mkCard('a')]));
    expect(ch1.closed).toBe(true);
    expect(FakeBC.uiChannel()).not.toBe(ch1);
    FakeBC.throwOnNew = true;
    const third = await mountUi(dataset([mkCard('a')]));
    expect(host0(third)).toContain('Spaced Repetition');
    vi.stubGlobal('BroadcastChannel', undefined);
    const fourth = await mountUi(dataset([mkCard('a')]));
    expect(host0(fourth)).toContain('Spaced Repetition');
  });
  it('channels without unref() are fine', async () => {
    const orig = FakeBC.prototype.addEventListener;
    const { host } = await mountUi(dataset([mkCard('a')]));
    const ch = FakeBC.uiChannel()!;
    (ch as any).unref = undefined;
    ch.listeners.forEach((cb) => cb());
    await flush();
    expect(host.querySelector('.abhi-srs-wrap')).not.toBeNull();
    expect(FakeBC.prototype.addEventListener).toBe(orig);
  });
});
const host0 = (m: { host: HTMLElement }) => m.host.textContent ?? '';

describe('init, language and defensive paths', () => {
  it('shows the localized loading text before init and the localized error when the deck cannot be loaded', async () => {
    const { host, ui } = await mountUi(dataset([]), 'pt', { init: false });
    expect(host.innerHTML).toBe('');
    const p = ui.init();
    expect(text(host, '.abhi-srs-loading')).toBe('Carregando tratado e baralho canônico…');
    await p;
    await flush();
    expect(host.querySelector('.abhi-srs-wrap')).not.toBeNull();
    const failing = await mountUi(null, 'es', { fetchFails: true });
    expect(text(failing.host, '.abhi-srs-empty')).toBe('No se pudo cargar la baraja del Abhidhammatthasaṅgaha.');
  });
  it('rejects malformed payloads (null, missing chapters or cards) with the error UI', async () => {
    for (const bad of [null, {}, { chapters: [] }, { cards: [] }, { chapters: {}, cards: [] }, { chapters: [], cards: 'x' }]) {
      const { host } = await mountUi(bad, 'en');
      expect(text(host, '.abhi-srs-empty')).toBe('Failed to load the Abhidhammatthasaṅgaha deck.');
    }
  });
  it('init hydrates the UI from stored progress and keeps the pace target', async () => {
    saveAnkiConfig({ ...DEFAULT_ANKI_CONFIG, paceTargetMs: 0 });
    saveAnkiCardStates({ a: st('a', { phase: 'review', dueAt: NOW + DAY, lastReviewAt: NOW - DAY, reps: 1 }) });
    const { host } = await mountUi(dataset([mkCard('a'), mkCard('b')]));
    expect($$(host, '.abhi-tele-pill strong')[0]!.textContent).toBe('1/2 (50%)');
    expect(ls(K.config).paceTargetMs).toBe(NOW + 30 * DAY); // initialised on first session
  });
  it('setLang re-renders in the new language; same language is a no-op; invalid languageChanged values are ignored', async () => {
    const { ui, host } = await mountUi(dataset([mkCard('a')]), 'en');
    const node = $(host, '.abhi-srs-wrap');
    ui.setLang('en');
    expect($(host, '.abhi-srs-wrap')).toBe(node);
    ui.setLang('pt');
    expect(text(host, '.abhi-srs-title')).toContain('Repetição Espaçada');
    settings.uiLang = 'es';
    window.dispatchEvent(new Event('languageChanged'));
    expect(text(host, '.abhi-srs-title')).toContain('Repetición Espaciada');
    (settings as any).uiLang = 'fr';
    window.dispatchEvent(new Event('languageChanged'));
    expect(text(host, '.abhi-srs-title')).toContain('Repetición Espaciada');
    settings.uiLang = 'en';
    window.dispatchEvent(new Event('languageChanged'));
    expect(text(host, '.abhi-srs-title')).toContain('Spaced Repetition');
    settings.uiLang = 'pt';
  });
  it('before the dataset is loaded, render() shows the loading text and private actions are inert', async () => {
    const { ui, host } = await mountUi(dataset([mkCard('a')]), 'en', { init: false });
    (ui as any).render();
    expect(text(host, '.abhi-srs-loading')).toBe('Loading canonical treatise deck…');
    (ui as any).startProportionalExtraBatch(null, false);
    (ui as any).startEarlyReviewOnly(null, false);
    (ui as any).refreshQueueAndShowNext();
    (ui as any).flipCard();
    (ui as any).rateCard(3);
    expect((ui as any).view).toBe('overview');
    expect(localStorage.getItem(K.states)).toBeNull();
  });
  it('re-reading storage while in the overview uses today\'s stats (retention label)', async () => {
    saveAnkiStats(stats({ totalReviewed: 3, reviewedToday: 3, correctToday: 1 }));
    const { host } = await mountUi(dataset([mkCard('a')]));
    expect($$(host, '.abhi-tele-pill strong')[3]!.textContent).toBe('33%'); // round(1/3*100)
  });
});

describe('export snapshot is consistent with the library helpers', () => {
  it('serializeProgressBackup(buildLocalStorageSnapshot()) matches what the export button downloads', async () => {
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    saveAnkiCardStates({ a: st('a', { phase: 'review', dueAt: NOW + DAY, lastReviewAt: NOW - 1000, reps: 2 }) });
    saveAnkiStats(stats({ totalReviewed: 2 }));
    const { host } = await mountUi(dataset([mkCard('a')]));
    click(host, '.abhi-btn-export-vault');
    const blob = (URL.createObjectURL as any).mock.calls[0][0] as Blob;
    const expected = JSON.parse(serializeProgressBackup(buildLocalStorageSnapshot([], 2)));
    const actual = JSON.parse(await blob.text());
    expect(actual.states).toEqual(expected.states);
    expect(actual.stats).toEqual(expected.stats);
    expect(typeof AbhidhammaSrsUI).toBe('function');
    key('x');
  });
});
