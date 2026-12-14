// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mulberry32 } from "../../src/abhidhammavatara/synthesis-challenge.js";
import {
  createEmptyVerseQuest,
  parseVerseBank,
  verseWords,
  wordsOf,
} from "../../src/abhidhammavatara/verse-quest-engine.js";
import { AvataraVerseQuestView, type VerseQuestRenderOptions } from "../../src/abhidhammavatara/verse-quest-view.js";
import type { VerseItem, VerseQuestProgress, VerseState } from "../../src/abhidhammavatara/verse-quest-types.js";

const BANK = parseVerseBank(JSON.parse(readFileSync("data/srs/abhidhammavatara_verses.json", "utf-8")))!;
const NOW = new Date(2026, 0, 10, 12, 0, 0).getTime();
const DAY = 86_400_000;
const LABELS: Record<number, string> = { 1: "1. Cittaniddeso", 2: "2. Cetasikaniddeso" };

const state = (level: number, dueAt = NOW - 1000, intervalDays = 1): VerseState => ({
  level, intervalDays, dueAt, lapses: 0, attempts: 1, correct: 1, lastAt: NOW - DAY,
});
const verse = (n: number): VerseItem => BANK.find((v) => v.n === n)!;

describe("verse quest view", () => {
  let host: HTMLElement;
  let progress: VerseQuestProgress;
  let view: AvataraVerseQuestView;
  let updates: VerseQuestProgress[];
  let lang: "pt" | "en" | "es";

  const options = (over: Partial<VerseQuestRenderOptions> = {}): VerseQuestRenderOptions => ({
    bank: BANK, loadFailed: false, chapterLabels: LABELS, now: NOW, ...over,
  });
  const mount = (over: Partial<VerseQuestRenderOptions> = {}) =>
    view.render(host, progress, lang, { onUpdate: (n) => { progress = n; updates.push(n); } }, options(over));
  const q = <T extends HTMLElement>(s: string) => host.querySelector<T>(s)!;
  const qa = <T extends HTMLElement>(s: string) => [...host.querySelectorAll<T>(s)];
  const startToday = () => { q("[data-vq-start]").click(); };

  beforeEach(() => {
    document.body.innerHTML = "";
    host = document.createElement("div");
    document.body.appendChild(host);
    view = new AvataraVerseQuestView();
    progress = createEmptyVerseQuest(NOW);
    updates = [];
    lang = "en";
    const rng = mulberry32(7);
    vi.spyOn(Math, "random").mockImplementation(rng);
  });
  afterEach(() => vi.restoreAllMocks());

  it("shows a loading message, then a failure message, in every language", () => {
    for (const l of ["pt", "en", "es"] as const) {
      lang = l;
      mount({ bank: null });
      expect(q('[role="status"]').textContent!.length).toBeGreaterThan(10);
      mount({ bank: null, loadFailed: true });
      expect(q('[role="status"]').textContent).toMatch(/conex|connection|conexión/i);
    }
  });

  it("home: level, xp, streak, 25 chapter cards, locked bosses, enabled start", () => {
    mount();
    expect(q("[data-vq-level]").textContent).toBe("1");
    expect(q("[data-vq-xp]").textContent).toBe("0");
    expect(q("[data-vq-mastered]").textContent).toBe("0");
    expect(qa("[data-vq-chapter-card]")).toHaveLength(25);
    expect(q("[data-vq-chapter-card='1'] .av-vq-chname").textContent).toBe("1. Cittaniddeso");
    expect(q("[data-vq-chapter-card='0'] .av-vq-chname").textContent).toBe("Prologue");
    expect(q("[data-vq-chapter-card='5'] .av-vq-chname").textContent).toBe("5");
    expect(qa<HTMLButtonElement>("[data-vq-boss]").every((b) => b.disabled)).toBe(true);
    expect(q<HTMLButtonElement>("[data-vq-start]").disabled).toBe(false);
    expect(host.textContent).toContain("12 new verse(s)");
    expect(q(".av-vq-xpbar").getAttribute("role")).toBe("progressbar");
    expect(host.textContent).toContain("No achievements yet");
  });

  it("home: nothing to do → start disabled; a click does nothing", () => {
    progress = { ...progress, daily: { ...progress.daily, newStarted: 99 } };
    mount();
    expect(q<HTMLButtonElement>("[data-vq-start]").disabled).toBe(true);
    expect(host.textContent).toContain("Nothing due");
    q("[data-vq-start]").click();
    expect(host.querySelector(".av-vq-play")).toBeNull();
  });

  it("exercise 1: wrong choice → feedback with the right translation, then continue to the end → summary", () => {
    progress = { ...progress, goal: 2 };
    mount();
    startToday();
    expect(host.querySelector(".av-vq-play")).not.toBeNull();
    expect(q("[data-vq-step]").textContent).toBe("Question 1 of 2");
    const first = verse(1);
    const wrong = qa<HTMLButtonElement>("[data-vq-meaning]").find((b) => b.textContent !== first.tr.en)!;
    wrong.click();
    expect(qa<HTMLButtonElement>("[data-vq-meaning]").every((b) => b.disabled)).toBe(true);
    expect(q(".av-vq-opt.is-wrong").textContent).toBe(wrong.textContent);
    expect(q(".av-vq-opt.is-right").textContent).toBe(first.tr.en);
    expect(q("[data-vq-feedback]").textContent).toContain("Not yet.");
    expect(q("[data-vq-feedback]").textContent).toContain(first.tr.en);
    expect(updates).toHaveLength(1);
    expect(progress.verses["1"]!.level).toBe(0);
    q("[data-vq-next]").click();
    expect(q("[data-vq-step]").textContent).toBe("Question 2 of 2");
    const second = verse(2);
    qa<HTMLButtonElement>("[data-vq-meaning]").find((b) => b.textContent === second.tr.en)!.click();
    expect(q("[data-vq-feedback]").textContent).toContain("Correct!");
    expect(q("[data-vq-feedback]").textContent).toContain("+58 XP"); // 8 + the 50 XP daily-goal bonus
    expect(q("[data-vq-next]").textContent).toBe("See result");
    q("[data-vq-next]").click();
    expect(q("[data-vq-summary-score]").textContent).toBe("1 of 2 correct");
    expect(q("[data-vq-summary-xp]").textContent).toBe(`+${8 + 50} XP`);
    expect(host.textContent).toContain("Daily goal done! +50 XP");
    expect(host.textContent).toContain("First verse");
    q("[data-vq-home]").click();
    expect(q("[data-vq-xp]").textContent).toBe("58");
    expect(host.textContent).toContain("First verse");
    expect(q("[data-vq-streak]").textContent).toBe("1");
  });

  it("exercise 2: tap words into the gaps, clear, wrong and right", () => {
    progress = { ...progress, verses: { "1": state(1) }, daily: { ...progress.daily, newStarted: 99 } };
    mount();
    startToday();
    expect(q(".av-vq-play").textContent).toContain("2 · Gaps");
    const gaps = qa("[data-vq-gap]");
    expect(gaps.length).toBeGreaterThanOrEqual(1);
    const chips = qa<HTMLButtonElement>("[data-vq-opt]");
    chips[0]!.click();
    expect(q("[data-vq-gap='0']").textContent).toBe(chips[0]!.dataset.vqOpt);
    expect(qa<HTMLButtonElement>("[data-vq-opt]").find((c) => c.dataset.vqOpt === chips[0]!.dataset.vqOpt)!.disabled).toBe(true);
    q("[data-vq-clear]").click();
    expect(q("[data-vq-gap='0']").textContent).toBe("____");
    // choose right words in the right order
    const words = verseWords(verse(1));
    const hiddenWords = qa("[data-vq-gap]").map((_, k) => k);
    expect(hiddenWords.length).toBe(gaps.length);
    // find the correct words by trying each chip order that the engine accepts: read them from the bank via the cloze definition
    const correct = qa<HTMLButtonElement>("[data-vq-opt]").map((c) => c.dataset.vqOpt!).filter((w) => words.includes(w));
    // order = order in the verse
    const ordered = [...correct].sort((a, b) => words.indexOf(a) - words.indexOf(b));
    for (const w of ordered) qa<HTMLButtonElement>("[data-vq-opt]").find((c) => c.dataset.vqOpt === w)!.click();
    // extra clicks past the number of gaps are ignored
    const spare = qa<HTMLButtonElement>("[data-vq-opt]").find((c) => !c.disabled);
    spare?.click();
    q("[data-vq-check]").click();
    expect(q("[data-vq-feedback]").textContent).toContain("Correct!");
    expect(progress.verses["1"]!.level).toBe(2);
    q("[data-vq-next]").click();
    expect(q("[data-vq-summary-score]").textContent).toBe("1 of 1 correct");
  });

  it("exercise 3: inline blanks, tolerant of missing diacritics, Enter submits, note shown", () => {
    progress = { ...progress, verses: { "1": state(2) }, daily: { ...progress.daily, newStarted: 99 } };
    mount();
    startToday();
    const blanks = qa<HTMLInputElement>("[data-vq-blank]");
    const words = verseWords(verse(1));
    expect(blanks.length).toBe(Math.ceil(words.length / 2));
    blanks.forEach((b) => {
      b.value = words[Number(b.dataset.vqBlank)]!.normalize("NFD").replace(/[̀-ͯ]/g, "");
    });
    blanks[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
    blanks[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    const fb = q("[data-vq-feedback]").textContent!;
    expect(fb).toContain("Correct!");
    expect(fb).toContain("Accepted without diacritics");
    expect(qa(".av-vq-w.is-tolerant").length + qa(".av-vq-w.is-exact").length).toBe(blanks.length);
  });

  it("exercise 4 and 5: textarea, exact answer earns the bonus, wrong answer shows a diff, give-up reveals the verse", () => {
    const v1 = verse(1);
    const all = verseWords(v1);
    const firstLine = wordsOf(v1.lines[0]!).length;
    progress = { ...progress, verses: { "1": state(3), "2": state(4) }, daily: { ...progress.daily, newStarted: 99 } };
    mount();
    startToday();
    // verse 1 first (more overdue tie → order by dueAt equal → chapter interleave keeps text order)
    expect(q(".av-vq-play").textContent).toContain("4 · Pāda");
    expect(q(".av-vq-verse").textContent).toContain(v1.lines[0]!);
    q<HTMLTextAreaElement>("[data-vq-typed]").value = all.slice(firstLine).join(" ");
    q("[data-vq-check]").click();
    expect(q("[data-vq-feedback]").textContent).toContain("Correct!");
    expect(q("[data-vq-feedback]").textContent).toContain(`+${Math.round(30 * 1.2)} XP`);
    q("[data-vq-next]").click();
    // verse 2, exercise 5: only the first word is given
    expect(q(".av-vq-play").textContent).toContain("5 · Full verse");
    expect(q(".av-vq-cue").textContent).toContain("Verse 2");
    expect(q(".av-vq-cue").textContent).toContain(verseWords(verse(2))[0]!);
    q<HTMLTextAreaElement>("[data-vq-typed]").value = "foo bar";
    q("[data-vq-check]").click();
    expect(q("[data-vq-feedback]").textContent).toContain("Not yet.");
    expect(qa(".av-vq-w.is-missing, .av-vq-w.is-wrong").length).toBeGreaterThan(0);
    expect(progress.verses["2"]!.level).toBe(3); // dropped one level
    expect(q<HTMLTextAreaElement>("[data-vq-typed]").value).toBe("foo bar");
  });

  it("give up counts as a miss and reveals the answer (every level)", () => {
    progress = { ...progress, verses: { "1": state(1) }, daily: { ...progress.daily, newStarted: 99 } };
    mount();
    startToday();
    q("[data-vq-giveup]").click();
    expect(q("[data-vq-feedback]").textContent).toContain(verse(1).tr.en);
    expect(progress.totalCorrect).toBe(0);
    expect(progress.totalAnswers).toBe(1);
  });

  it("partial typed answers: ≥70 % is 'Almost', passes at 90 %", () => {
    const v1 = verse(1);
    const all = verseWords(v1);
    const typedAll = all.slice(1).join(" ");
    progress = { ...progress, verses: { "1": state(4) }, daily: { ...progress.daily, newStarted: 99 } };
    mount();
    startToday();
    const bad = all.slice(1).map((w, i) => (i === 0 ? "zzz" : w)).join(" ");
    q<HTMLTextAreaElement>("[data-vq-typed]").value = bad;
    q("[data-vq-check]").click();
    const n = all.length - 1;
    const acc = (n - 1) / n;
    expect(q("[data-vq-feedback]").textContent).toContain(acc >= 0.9 ? "Correct!" : acc >= 0.7 ? "Almost" : "Not yet.");
    expect(typedAll.length).toBeGreaterThan(5);
  });

  it("boss: locked until a chapter is half-learned, then 10 questions; victory and defeat", () => {
    const ch1 = BANK.filter((v) => v.chapter === 1).slice(0, 12);
    const verses = Object.fromEntries(ch1.map((v) => [String(v.n), state(3, NOW + DAY, 3)]));
    // make ≥ half of chapter 1 reach exercise 3
    const all1 = BANK.filter((v) => v.chapter === 1);
    for (const v of all1) verses[String(v.n)] = state(5, NOW + DAY, 14);
    progress = { ...progress, verses, daily: { ...progress.daily, newStarted: 99 } };
    mount();
    const bossBtn = q<HTMLButtonElement>("[data-vq-boss='1']");
    expect(bossBtn.disabled).toBe(false);
    expect(q<HTMLButtonElement>("[data-vq-boss='2']").disabled).toBe(true);
    bossBtn.click();
    expect(host.textContent).toContain("Chapter boss");
    expect(q("[data-vq-step]").textContent).toBe("Question 1 of 10");
    // lose: give up everything
    for (let i = 0; i < 10; i++) {
      q("[data-vq-giveup]").click();
      q("[data-vq-next]").click();
    }
    expect(q("[data-vq-boss-result]").textContent).toContain("held");
    q("[data-vq-home]").click();
    expect(progress.bossWins).toEqual([]);

    // win: answer each question exactly using the verse number shown in the header
    q("[data-vq-boss='1']").click();
    for (let i = 0; i < 10; i++) {
      const n = Number(/Verse (\d+)/.exec(q(".av-vq-head").textContent!)![1]);
      const v = verse(n);
      const words = verseWords(v);
      const lvl = q(".av-vq-play").textContent!.includes("4 · Pāda") ? 4 : 5;
      const firstLine = wordsOf(v.lines[0]!).length;
      q<HTMLTextAreaElement>("[data-vq-typed]").value = words.slice(lvl === 4 ? firstLine : 1).join(" ");
      q("[data-vq-check]").click();
      q("[data-vq-next]").click();
    }
    expect(q("[data-vq-boss-result]").textContent).toContain("Victory");
    expect(progress.bossWins).toEqual([1]);
    expect(progress.xp).toBeGreaterThan(200);
    q("[data-vq-home]").click();
    expect(q("[data-vq-boss='1']").textContent).toContain("🏆");
    expect(host.textContent).toContain("First boss");
  });

  it.each(["pt", "en", "es"] as const)("level-up, goal and chapter-badge lines appear in the summary (%s)", (l) => {
    lang = l;
    view = new AvataraVerseQuestView();
    const ch0 = BANK.filter((v) => v.chapter === 0);
    const verses: Record<string, VerseState> = {};
    for (const v of ch0) verses[String(v.n)] = { ...state(5, NOW - 1000, 14) };
    progress = { ...progress, xp: 95, goal: 3, verses, daily: { ...progress.daily, newStarted: 99 }, badges: [] };
    mount();
    startToday();
    for (let i = 0; i < ch0.length; i++) {
      const n = Number(q("[data-vq-verse]").dataset.vqVerse);
      q<HTMLTextAreaElement>("[data-vq-typed]").value = verseWords(verse(n)).slice(1).join(" ");
      q("[data-vq-check]").click();
      if (i >= 1) expect(q("[data-vq-feedback]").textContent).toMatch(/Combo ×\d/);
      q("[data-vq-next]").click();
    }
    const text = host.textContent!;
    expect(text).toMatch(/\d+ (of|de) 7/);
    expect(text).toMatch(/(Level|Nivel|Nível) \d+|(reached|alcanzado|Subiu)/);
    expect(text).toContain("Prologue".replace("Prologue", { pt: "Prólogo", en: "Prologue", es: "Prólogo" }[l]));
    expect(qa(".av-vq-badges li").length).toBeGreaterThanOrEqual(2);
    q("[data-vq-home]").click();
    expect(q("[data-vq-chapter-card='0'] .av-vq-stars").getAttribute("aria-label")).toMatch(/3 (of|de) 3/);
    expect(q("[data-vq-mastered]").textContent).toBe("7");
  });

  it("re-rendering while playing keeps the session (parent re-renders on language/tab changes)", () => {
    progress = { ...progress, verses: { "1": state(3) }, daily: { ...progress.daily, newStarted: 99 } };
    mount();
    startToday();
    lang = "pt";
    mount();
    expect(q("[data-vq-step]").textContent).toBe("Questão 1 de 1");
    expect(q(".av-vq-help").textContent).toContain("primeira linha");
    lang = "es";
    mount();
    expect(q(".av-vq-help").textContent).toContain("primera línea");
  });

  it("chapter training uses that chapter only, and after a finished session the home button leaves the summary", () => {
    mount();
    q("[data-vq-train='2']").click();
    expect(q(".av-vq-head").textContent).toContain("Verse 67");
    const total = Number(/of (\d+)/.exec(q("[data-vq-step]").textContent!)![1]);
    expect(total).toBe(20);
    for (let i = 0; i < total; i++) {
      q("[data-vq-giveup]").click();
      q("[data-vq-next]").click();
    }
    expect(host.querySelector(".av-vq-summary")).not.toBeNull();
    q("[data-vq-home]").click();
    expect(host.querySelector(".av-vq-chapters")).not.toBeNull();
  });

  it("training an empty chapter does nothing", () => {
    progress = { ...progress, daily: { ...progress.daily, newStarted: 0 } };
    mount({ bank: BANK.filter((v) => v.chapter !== 2) });
    expect(host.querySelector("[data-vq-train='2']")).toBeNull();
  });

  it("every language renders the home and a play screen without raw markup leaking", () => {
    for (const l of ["pt", "en", "es"] as const) {
      lang = l;
      view = new AvataraVerseQuestView();
      progress = createEmptyVerseQuest(NOW);
      mount();
      expect(q(".av-vq h2").textContent!.length).toBeGreaterThan(5);
      startToday();
      expect(q(".av-vq-help").textContent!.length).toBeGreaterThan(10);
      expect(host.innerHTML).not.toContain("undefined");
      const tampered = host.querySelectorAll("script, img");
      expect(tampered).toHaveLength(0);
    }
  });
});

describe("verse quest view — edge states", () => {
  let host: HTMLElement;
  beforeEach(() => {
    document.body.innerHTML = "";
    host = document.createElement("div");
    document.body.appendChild(host);
    vi.spyOn(Math, "random").mockImplementation(mulberry32(3));
  });
  afterEach(() => vi.restoreAllMocks());
  const base = createEmptyVerseQuest(NOW);
  const cb = { onUpdate: () => undefined };
  const opts: VerseQuestRenderOptions = { bank: BANK, loadFailed: false, chapterLabels: LABELS, now: NOW };

  it("uses the real clock when no `now` is given", () => {
    const v = new AvataraVerseQuestView();
    v.render(host, createEmptyVerseQuest(), "en", cb, { bank: BANK, loadFailed: false, chapterLabels: LABELS });
    expect(host.querySelector("[data-vq-start]")).not.toBeNull();
  });

  it("yesterday's practice count does not leak into today's goal bar", () => {
    const v = new AvataraVerseQuestView();
    const stale = { ...base, daily: { ...base.daily, day: "2001-01-01", practiced: 11 } };
    v.render(host, stale, "en", cb, opts);
    expect(host.textContent).toContain("Today's goal: 0/12");
  });

  it("shows unknown badge ids as-is with a generic medal", () => {
    const v = new AvataraVerseQuestView();
    v.render(host, { ...base, badges: ["mystery_badge", "chapter_2"] }, "en", cb, opts);
    expect(host.querySelector(".av-vq-badge")!.textContent).toContain("mystery_badge");
    expect(host.textContent).toContain("🏅");
    expect(host.textContent).toContain("Chapter mastered: 2. Cetasikaniddeso");
  });

  it("training a chapter with nothing left to learn today starts nothing", () => {
    const v = new AvataraVerseQuestView();
    v.render(host, { ...base, daily: { ...base.daily, newStarted: 99 } }, "en", cb, opts);
    // newLimit 20 for chapter training: simulate an exhausted pool by only offering a started+not-due chapter
    const all2 = BANK.filter((x) => x.chapter === 2);
    const verses = Object.fromEntries(all2.map((x) => [String(x.n), state(2, NOW + DAY, 1)]));
    v.render(host, { ...base, verses }, "en", cb, opts);
    host.querySelector<HTMLButtonElement>("[data-vq-train='2']")!.click();
    expect(host.querySelector(".av-vq-play")).toBeNull();
  });

  it("re-rendering from the summary keeps the summary", () => {
    const v = new AvataraVerseQuestView();
    let progress: VerseQuestProgress = { ...base, verses: { "1": state(1) }, daily: { ...base.daily, newStarted: 99 } };
    const callbacks = { onUpdate: (n: VerseQuestProgress) => { progress = n; } };
    v.render(host, progress, "en", callbacks, opts);
    host.querySelector<HTMLButtonElement>("[data-vq-start]")!.click();
    host.querySelector<HTMLButtonElement>("[data-vq-giveup]")!.click();
    host.querySelector<HTMLButtonElement>("[data-vq-next]")!.click();
    expect(host.querySelector(".av-vq-summary")).not.toBeNull();
    v.render(host, progress, "en", callbacks, opts);
    expect(host.querySelector(".av-vq-summary")).not.toBeNull();
  });
});
