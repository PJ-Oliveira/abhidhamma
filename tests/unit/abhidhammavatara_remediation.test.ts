// @vitest-environment jsdom
/** Regressions fixed in docs/REMEDIATION_PLAN_2026-12_en.md, items V1–V9 (games, quest, notes, backup, board). */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildExercise,
  checkpointVerses,
  CHECKPOINTS,
  createEmptyVerseQuest,
  currentStreak,
  foldWord,
  parseVerseBank,
  playerLevel,
  verseWords,
} from "../../src/abhidhammavatara/verse-quest-engine.js";
import { allTetradItems, tetradTile, translateTetradChoice } from "../../src/abhidhammavatara/tetrad-engine.js";
import { mulberry32 } from "../../src/abhidhammavatara/synthesis-challenge.js";
import { AvataraVerseQuestView } from "../../src/abhidhammavatara/verse-quest-view.js";
import { AvataraStudyView } from "../../src/abhidhammavatara/study-view.js";
import { AvataraGameView } from "../../src/abhidhammavatara/game-view.js";
import { AvataraSynthesisView } from "../../src/abhidhammavatara/synthesis-view.js";
import { createEmptySynthesisProgress, TILE_WIDTH } from "../../src/abhidhammavatara/synthesis-engine.js";
import {
  createEmptyAvataraAnkiState,
  mergeAvataraAnkiStates,
  parseAvataraAnkiBackup,
  type AvataraAnkiState,
} from "../../src/abhidhammavatara/anki-engine.js";
import { createEmptyAvataraProgress, parseAvataraBackupJson, serializeAvataraBackupJson } from "../../src/abhidhammavatara/storage.js";
import { computeGlobalStudySummary, currentStudyStreak, localDayString } from "../../src/abhidhammavatara/study-engine.js";
import type { AvataraDataset, AvataraLang, AvataraProgressSnapshot } from "../../src/abhidhammavatara/types.js";
import type { AvataraSynthesisProgress } from "../../src/abhidhammavatara/synthesis-types.js";
import type { VerseItem, VerseQuestProgress, VerseState } from "../../src/abhidhammavatara/verse-quest-types.js";

const BANK = parseVerseBank(JSON.parse(readFileSync("data/srs/abhidhammavatara_verses.json", "utf-8")))!;
const DATASET = JSON.parse(readFileSync("data/srs/abhidhammavatara_dataset.json", "utf-8")) as AvataraDataset;
const NOW = new Date(2026, 0, 10, 12, 0, 0).getTime();
const DAY = 86_400_000;
const st = (level: number, dueAt = NOW - 1000, intervalDays = 3): VerseState => ({
  level, intervalDays, dueAt, lapses: 0, attempts: 1, correct: 1, lastAt: NOW - 1000,
});
const fold = (s: string) => s.normalize("NFD").replace(/[^\p{L}\p{N}]+/gu, "").toLowerCase();

describe("verse quest exercises have one right answer", () => {
  it("exercise 1 never offers two options that read the same, for any verse of the bank", () => {
    for (const v of BANK) {
      const ex = buildExercise(BANK, v.n, 1, mulberry32(v.n));
      if (ex.level !== 1) throw new Error("level");
      const opts = ex.optionVerseNs.map((n) => BANK.find((b) => b.n === n)!);
      expect(opts).toHaveLength(4);
      for (const lang of ["pt", "en", "es"] as const) {
        expect(new Set(opts.map((o) => fold(o.tr[lang]))).size, `verse ${v.n} ${lang}`).toBe(4);
      }
      expect(new Set(opts.map((o) => fold(o.lines.join("")))).size, `verse ${v.n} pali`).toBe(4);
    }
  });

  it("exercise 2 hides two different words, or a single gap when the verse repeats one word", () => {
    for (const v of BANK) {
      for (const seed of [1, 2, 3]) {
        const ex = buildExercise(BANK, v.n, 2, mulberry32(seed * 1000 + v.n));
        if (ex.level !== 2) throw new Error("level");
        const hidden = ex.hidden.map((i) => foldWord(verseWords(v)[i]!));
        expect(new Set(hidden).size, `verse ${v.n}`).toBe(hidden.length);
      }
    }
    const tr = { pt: "p", en: "e", es: "s" };
    const repeated = [{ n: 1, chapter: 1, lines: ["dhammo dhammo"], tr }] as unknown as VerseItem[];
    const ex = buildExercise(repeated, 1, 2, mulberry32(1));
    expect(ex.level === 2 && ex.hidden).toHaveLength(1);
  });
});

describe("streaks are over once a day is missed", () => {
  it("verse quest: counts today or yesterday as the last day, nothing older", () => {
    const p = { ...createEmptyVerseQuest(NOW), streakDays: 6 };
    expect(currentStreak({ ...p, lastDay: localDayString(NOW) }, NOW)).toBe(6);
    expect(currentStreak({ ...p, lastDay: localDayString(NOW - DAY) }, NOW)).toBe(6);
    expect(currentStreak({ ...p, lastDay: localDayString(NOW - 2 * DAY) }, NOW)).toBe(0);
    expect(currentStreak({ ...p, lastDay: localDayString(Date.now()) })).toBe(6);
  });

  it("study view: the same rule", () => {
    const at = (day: number): AvataraProgressSnapshot => {
      const p = createEmptyAvataraProgress(NOW);
      return { ...p, studyStats: { ...p.studyStats, streakDays: 4, lastStudyDate: localDayString(day) } };
    };
    expect(computeGlobalStudySummary(DATASET, at(NOW - DAY), NOW).streakDays).toBe(4);
    expect(computeGlobalStudySummary(DATASET, at(NOW - 3 * DAY), NOW).streakDays).toBe(0);
    expect(currentStudyStreak(at(Date.now()).studyStats)).toBe(4);
  });
});

describe("verse quest view", () => {
  let host: HTMLElement;
  let progress: VerseQuestProgress;
  let view: AvataraVerseQuestView;
  let lang: AvataraLang;
  const mount = () =>
    view.render(host, progress, lang, { onUpdate: (n) => { progress = n; } }, { bank: BANK, loadFailed: false, chapterLabels: {}, now: NOW });
  const q = <T extends HTMLElement>(s: string) => host.querySelector<T>(s)!;
  const qa = <T extends HTMLElement>(s: string) => [...host.querySelectorAll<T>(s)];
  const only = (level: number) => {
    progress = { ...progress, verses: { "1": st(level) }, daily: { ...progress.daily, newStarted: 99 } };
  };

  beforeEach(() => {
    document.body.innerHTML = "";
    host = document.createElement("div");
    document.body.appendChild(host);
    view = new AvataraVerseQuestView();
    progress = createEmptyVerseQuest(NOW);
    lang = "en";
    vi.spyOn(Math, "random").mockImplementation(mulberry32(5));
  });
  afterEach(() => vi.restoreAllMocks());

  it("exercise 3 keeps what was written in each gap, marked right or wrong", () => {
    only(2);
    mount();
    q("[data-vq-start]").click();
    const words = verseWords(BANK[0]!);
    const blanks = qa<HTMLInputElement>("[data-vq-blank]");
    expect(document.activeElement).toBe(blanks[0]);
    blanks.forEach((b) => { b.value = words[Number(b.dataset.vqBlank)]!; });
    blanks[blanks.length - 1]!.value = "xyz";
    q("[data-vq-check]").click();
    const after = qa<HTMLInputElement>("[data-vq-blank]");
    expect(after[0]!.value).toBe(words[Number(after[0]!.dataset.vqBlank)]);
    expect(after[0]!.classList.contains("is-exact")).toBe(true);
    expect(after[after.length - 1]!.value).toBe("xyz");
    expect(after[after.length - 1]!.classList.contains("is-wrong")).toBe(true);
    expect(document.activeElement).toBe(q("[data-vq-next]"));
  });

  it("the diacritics note appears only when marks are all that differs", () => {
    const text = verseWords(BANK[0]!).slice(1);
    const answer = (typed: string) => {
      view = new AvataraVerseQuestView();
      progress = createEmptyVerseQuest(NOW);
      only(4);
      mount();
      q("[data-vq-start]").click();
      q<HTMLTextAreaElement>("[data-vq-typed]").value = typed;
      q("[data-vq-check]").click();
      return host.querySelector(".av-vq-note")?.textContent ?? "";
    };
    expect(answer(text.join(" "))).toBe("");
    expect(answer(text.map((w) => w.normalize("NFD").replace(/[\u0300-\u036f]/g, "")).join(" "))).toContain("without diacritics");
    // every word right plus one too many: passes, but the marks were all there
    expect(answer([...text, "ca"].join(" "))).toBe("");
  });

  it("leaving a boss or a checkpoint half way records nothing and does not carry over to the next session", () => {
    const range = checkpointVerses(BANK, CHECKPOINTS[0]!);
    progress = { ...progress, verses: Object.fromEntries(range.map((v) => [String(v.n), st(3)])) };
    mount();
    q("[data-vq-checkpoint='A']").click();
    expect(q("[data-vq-leave]").textContent).toContain("Leave session");
    q("[data-vq-leave]").click();
    expect(document.activeElement).toBe(q("[data-vq-heading]"));
    expect(progress.checkpoints.A).toBeUndefined();
    q("[data-vq-train='1']").click();
    while (host.querySelector("[data-vq-giveup]")) {
      q("[data-vq-giveup]").click();
      q("[data-vq-next]").click();
    }
    expect(host.querySelector(".av-vq-summary")).not.toBeNull();
    expect(host.querySelector("[data-vq-checkpoint-result]")).toBeNull();
    expect(progress.checkpoints.A).toBeUndefined();
  });

  it("the prize for beating a boss is part of the session's XP and can raise the level", () => {
    const chapter = BANK.filter((v) => v.chapter === 1);
    progress = { ...progress, verses: Object.fromEntries(chapter.map((v) => [String(v.n), st(3, NOW + DAY)])) };
    // just below the next level once the ten answers are in, so that the prize is what crosses it
    mount();
    const before = progress.xp;
    q("[data-vq-boss='1']").click();
    let steps = 0;
    while (host.querySelector("[data-vq-verse]") && steps++ < 20) {
      const verse = BANK.find((v) => v.n === Number(q("[data-vq-verse]").dataset.vqVerse))!;
      const words = verseWords(verse);
      const typed = host.querySelector<HTMLTextAreaElement>("[data-vq-typed]");
      if (typed) {
        const firstLine = host.querySelector(".av-vq-cue") ? 1 : verseWords({ ...verse, lines: verse.lines.slice(0, 1) }).length;
        typed.value = words.slice(firstLine).join(" ");
        q("[data-vq-check]").click();
      } else if (host.querySelector("[data-vq-blank]")) {
        qa<HTMLInputElement>("[data-vq-blank]").forEach((b) => { b.value = words[Number(b.dataset.vqBlank)]!; });
        q("[data-vq-check]").click();
      } else if (host.querySelector("[data-vq-meaning]")) {
        q(`[data-vq-meaning="${verse.n}"]`).click();
      } else throw new Error("unexpected exercise");
      if (q("[data-vq-next]").textContent === "See result") {
        const cost = playerLevel(progress.xp).toNext;
        // the view keeps its own copy: hand it one that sits 1 XP under the next level
        progress = { ...progress, xp: progress.xp + cost - 1 };
        mount();
      }
      q("[data-vq-next]").click();
    }
    expect(progress.bossWins).toEqual([1]);
    const shown = Number(/\d+/.exec(q("[data-vq-summary-xp]").textContent!)![0]);
    expect(shown).toBeGreaterThanOrEqual(200);
    expect(progress.xp).toBeGreaterThan(before);
    expect(host.textContent).toMatch(new RegExp(`level ${playerLevel(progress.xp).level}`, "i"));
  });

  it("an empty training says so next to the button, once, on the home and in the reading view", () => {
    const all = Object.fromEntries(BANK.map((v) => [String(v.n), st(3, NOW + DAY)]));
    progress = { ...progress, verses: all };
    mount();
    q("[data-vq-train='1']").click();
    q("[data-vq-train='2']").click();
    expect(qa("[data-vq-notice]")).toHaveLength(1);
    expect(q("[data-vq-notice]").closest("li")!.dataset.vqChapterCard).toBe("2");
    expect(q("[data-vq-notice]").getAttribute("role")).toBe("status");
    q("[data-vq-read='1']").click();
    expect(document.activeElement).toBe(q("[data-vq-heading]"));
    q("[data-vq-read-train]").click();
    expect(q("[data-vq-notice]").textContent).toContain("Nothing to train");
  });

  it("a plain redraw does not take the focus away", () => {
    only(4);
    mount();
    expect(document.activeElement).toBe(document.body);
    q("[data-vq-start]").click();
    const outside = document.body.appendChild(document.createElement("button"));
    outside.focus();
    mount();
    expect(document.activeElement).toBe(outside);
  });

  it("filling the first gap of exercise 2 moves to the next word, filling the last one to Check", () => {
    only(1);
    mount();
    q("[data-vq-start]").click();
    expect(document.activeElement).toBe(q(".av-vq-play"));
    q("[data-vq-opt]:enabled").click();
    expect(document.activeElement).toBe(q("[data-vq-opt]:enabled"));
    q("[data-vq-opt]:enabled").click();
    expect(document.activeElement).toBe(q("[data-vq-check]"));
  });

  it("four criteria: the confidence chosen is the one recorded", () => {
    mount();
    q("[data-vq-tetrad]").click();
    q('[data-vq-conf="sure"]').click();
    q('[data-tt-choice="0"]').click();
    expect(progress.calibration.sure.n).toBe(1);
    expect(progress.calibration.unsure.n).toBe(0);
    q("[data-tt-next]").click();
    expect(q('[data-vq-conf="unsure"]').getAttribute("aria-pressed")).toBe("true");
  });

  it("four criteria: a right choice keeps the options on screen, and the language can change half way", () => {
    mount();
    q("[data-vq-tetrad]").click();
    const right = () => {
      const [, name, code, crit] = /^(.*) \((.*)\) — (.*)$/.exec(q(".av-vq-verse").textContent!)!;
      return allTetradItems().find((it) => {
        const t = tetradTile(it);
        const words: Record<string, RegExp> = { top: /Characteristic/, right: /Function/, bottom: /Manifestation/, left: /cause/i };
        return t.paliName === name && t.code === code && words[it.side]!.test(crit!);
      })!;
    };
    const item = right();
    lang = "es";
    mount();
    const wanted = tetradTile(item).edges[item.side].attribute.es;
    const options = qa("[data-tt-choice]").map((b) => b.textContent);
    expect(options).toContain(wanted);
    qa("[data-tt-choice]").find((b) => b.textContent === wanted)!.click();
    expect(progress.tetrads[item.key]!.level).toBe(1); // recognised, not yet typed from memory
    expect(q("[data-tt-feedback]").classList.contains("is-valid")).toBe(true);
    expect(qa("[data-tt-choice]")).toHaveLength(4);
    expect(host.querySelector("[data-tt-input]")).toBeNull();
    lang = "pt";
    mount();
    expect(qa(".av-vq-opt.is-right").map((b) => b.textContent)).toEqual([tetradTile(item).edges[item.side].attribute.pt]);
    expect(translateTetradChoice(item, "not an answer", "pt", "en")).toBe("not an answer");
  });

  it("four criteria: Enter checks a typed term, other keys do not; the mean time has its own name", () => {
    const item = allTetradItems()[0]!;
    progress = { ...progress, tetrads: { [item.key]: st(1, NOW - 1000, 0) }, timing: { tetrad: { n: 1, ms: 2000 } } };
    mount();
    expect(host.textContent).toContain("four criteria: 2.0 s");
    q("[data-vq-tetrad]").click();
    const input = q<HTMLInputElement>("[data-tt-input]");
    expect(document.activeElement).toBe(input);
    input.value = "x";
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
    expect(host.querySelector("[data-tt-feedback]")).toBeNull();
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    expect(host.querySelector("[data-tt-feedback]")).not.toBeNull();
    expect(document.activeElement).toBe(q("[data-tt-next]"));
  });
});

describe("games: the place of an option does not give the answer away", () => {
  it.each(["ekavidhadi_matrix", "codana_arena", "lakkhana_upama", "gatha_forge"])("%s shows its options shuffled and keeps the order while answering", (mode) => {
    const container = document.createElement("div");
    const firsts = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      vi.spyOn(Math, "random").mockImplementation(mulberry32(seed));
      const view = new AvataraGameView();
      const progress = createEmptyAvataraProgress(NOW);
      view.render(container, DATASET, progress, "en", {
        onRecordAttempt: () => ({ awardedScore: 0, newStreak: 0 }),
        onRecordSession: () => undefined,
      });
      container.querySelector<HTMLButtonElement>(`[data-play-mode="${mode}"]`)!.click();
      const sel = "[data-single-choice], [data-codana-fallacy], [data-codana-refutation], [data-gatha-tika]";
      const order = () => [...container.querySelectorAll<HTMLElement>(sel)].map((b) => b.textContent);
      const before = order();
      const b = container.querySelector<HTMLElement>(sel)!;
      firsts.add(Object.values(b.dataset)[0]!);
      b.click();
      expect(order()).toEqual(before);
      vi.restoreAllMocks();
    }
    expect(firsts.size).toBeGreaterThan(1);
  });

  it("writes session dates in the language of the interface", () => {
    const progress = createEmptyAvataraProgress(NOW);
    const withHistory = {
      ...progress,
      game: { ...progress.game, recentSessions: [{ mode: "gatha_forge", chapterFilter: null, score: 1, correct: 1, total: 1, playedAt: new Date(2026, 1, 25).getTime() }] },
    } as unknown as AvataraProgressSnapshot;
    const container = document.createElement("div");
    const cb = { onRecordAttempt: () => ({ awardedScore: 0, newStreak: 0 }), onRecordSession: () => undefined };
    new AvataraGameView().render(container, DATASET, withHistory, "pt", cb);
    expect(container.textContent).toContain("25/02/2026");
    new AvataraGameView().render(container, DATASET, withHistory, "en", cb);
    expect(container.textContent).toContain("2/25/2026");
  });
});

describe("study view", () => {
  const setup = () => {
    const container = document.createElement("div");
    const view = new AvataraStudyView();
    let progress = createEmptyAvataraProgress(NOW);
    const saved: string[] = [];
    const draw = () =>
      view.render(container, DATASET, progress, "en", {
        onToggleUnitRead: (id) => { progress = { ...progress, readUnitIds: [...progress.readUnitIds, id] }; draw(); },
        onSaveNote: (_id, text) => { saved.push(text); draw(); },
        onRateCard: () => undefined,
        onJumpToGameChapter: () => undefined,
      });
    draw();
    return { container, saved, draw };
  };

  it("a note being written survives marking the unit as read, and is saved as written", () => {
    const { container, saved } = setup();
    container.querySelector<HTMLButtonElement>('[data-action="open-chapter"]')!.click();
    const area = () => container.querySelector<HTMLTextAreaElement>("textarea[data-note-input]")!;
    expect(area().getAttribute("aria-label")).toMatch(/^Your note: ./);
    area().value = "half a thought";
    area().dispatchEvent(new Event("input"));
    container.querySelector<HTMLButtonElement>('[data-action="toggle-read"]')!.click();
    expect(area().value).toBe("half a thought");
    container.querySelector<HTMLButtonElement>('[data-action="save-note"]')!.click();
    expect(saved).toEqual(["half a thought"]);
    expect(area().value).toBe(""); // this host does not store the note, so the draft is really gone
  });

  it("the review buttons count what the chosen filters let through", () => {
    const { container } = setup();
    const count = (sel: string) => Number(/\((\d+)\)/.exec(container.querySelector(sel)!.textContent!)![1]);
    const all = count('[data-action="start-global-srs"]');
    const chapter = count('[data-action="chapter-srs"][data-chapter="1"]');
    const pick = (f: string, v: string) => {
      const s = container.querySelector<HTMLSelectElement>(`select[data-filter="${f}"]`)!;
      s.value = v;
      s.dispatchEvent(new Event("change"));
    };
    pick("dimension", "mula_gatha");
    expect(count('[data-action="chapter-srs"][data-chapter="1"]')).toBeLessThan(chapter);
    pick("act", DATASET.acts[0]!.id);
    const some = count('[data-action="start-global-srs"]');
    expect(some).toBeLessThan(all);
    container.querySelector<HTMLButtonElement>('[data-action="start-global-srs"]')!.click();
    expect(container.querySelector(".av-subnav .av-badge")!.textContent!.replace(/\s+/g, " ")).toContain(`1 / ${some}`);
  });

  it("every chapter progress bar has a name", () => {
    const { container } = setup();
    const names = [...container.querySelectorAll('[role="progressbar"]')].map((b) => b.getAttribute("aria-label"));
    expect(names).toHaveLength(24);
    expect(new Set(names).size).toBe(24);
    expect(names[0]).toBe("Progress of chapter 1");
  });
});

describe("backup includes the Anki deck", () => {
  const card = (id: string, lastReviewAt: number, reps = 1) =>
    ({ id, phase: "review", step: 0, intervalDays: 3, lapsedIntervalDays: 0, easeFactor: 2.5, reps, lapses: 0, dueAt: 1, lastReviewAt }) as AvataraAnkiState["cards"][string];
  const state = (over: Partial<AvataraAnkiState>): AvataraAnkiState => ({ ...createEmptyAvataraAnkiState(NOW), ...over });

  it("travels in the same file, which older versions still read", () => {
    const text = serializeAvataraBackupJson(createEmptyAvataraProgress(NOW), state({ cards: { a: card("a", 5) } }));
    expect(parseAvataraBackupJson(text)).not.toHaveProperty("anki");
    expect(parseAvataraAnkiBackup(text)!.cards.a!.lastReviewAt).toBe(5);
    expect(parseAvataraAnkiBackup(serializeAvataraBackupJson(createEmptyAvataraProgress(NOW)))).toBeNull();
    expect(parseAvataraAnkiBackup("[]")).toBeNull();
    expect(parseAvataraAnkiBackup('{"anki":{"version":2}}')).toBeNull();
  });

  it("merging keeps the most recent review of each card and never forgets today's new cards", () => {
    const a = state({ newDay: "2026-01-10", newToday: 4, cards: { x: card("x", 10), y: card("y", 10), z: card("z", 10, 5) } });
    const b = state({ newDay: "2026-01-10", newToday: 7, cards: { x: card("x", 20), y: card("y", 5), z: card("z", 10, 6), w: card("w", 1) } });
    const m = mergeAvataraAnkiStates(a, b);
    expect([m.cards.x!.lastReviewAt, m.cards.y!.lastReviewAt, m.cards.z!.reps, m.cards.w!.lastReviewAt]).toEqual([20, 10, 6, 1]);
    expect(m.newToday).toBe(7);
    expect(mergeAvataraAnkiStates(a, { ...b, newDay: "2026-01-09" })).toMatchObject({ newDay: "2026-01-10", newToday: 4 });
    expect(mergeAvataraAnkiStates({ ...a, newDay: "2026-01-09" }, b)).toMatchObject({ newDay: "2026-01-10", newToday: 7 });
  });
});

describe("synthesis board: moving a block that already holds a bond", () => {
  let progress: AvataraSynthesisProgress;
  let root: HTMLElement;
  let view: AvataraSynthesisView;
  const draw = () => view.render(root, progress, "en", { onUpdateSynthesis: (n) => { progress = n; draw(); } });
  const tile = (i: number) => root.querySelectorAll<HTMLElement>(".av-tile")[i]!;
  const press = (i: number, key: string) => tile(i).dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  const xOf = (id: string) => progress.placedTiles.find((t) => t.instanceId === id)!.x;

  beforeEach(() => {
    document.body.innerHTML = "";
    root = document.body.appendChild(document.createElement("div"));
    view = new AvataraSynthesisView();
    progress = {
      ...createEmptySynthesisProgress(),
      placedTiles: [
        { instanceId: "a", tileId: "ci_01", x: 600, y: 600 },
        { instanceId: "b", tileId: "ct_01", x: 600 + TILE_WIDTH + 24, y: 600 },
      ],
    };
    draw();
  });

  it("the arrow keys can take it away again, and coming back counts once more", () => {
    press(1, "ArrowLeft");
    expect(xOf("b")).toBe(600 + TILE_WIDTH);
    expect(progress.validBondsFormed).toBe(1);
    press(1, "ArrowRight");
    expect(xOf("b")).toBe(600 + TILE_WIDTH + 24);
    expect(root.querySelector(".is-bonded")).toBeNull();
    press(1, "ArrowRight");
    expect(xOf("b")).toBe(600 + TILE_WIDTH + 48);
    press(1, "ArrowLeft");
    press(1, "ArrowLeft");
    expect(progress.validBondsFormed).toBe(2);
  });

  it.each([[1, "b"], [0, "a"]] as const)("dropping block %i back where it was forms no new bond", (i, id) => {
    press(1, "ArrowLeft");
    const x = xOf(id);
    const ptr = (type: string, dx: number) => Object.assign(new Event(type, { bubbles: true, cancelable: true }), { clientX: dx, clientY: 0, pointerId: 1 });
    const el = [...root.querySelectorAll<HTMLElement>(".av-tile")].find((t) => t.dataset.instanceId === id)!;
    expect(i).toBeLessThan(2);
    el.dispatchEvent(ptr("pointerdown", 0));
    el.dispatchEvent(ptr("pointermove", 8));
    el.dispatchEvent(ptr("pointerup", 8));
    expect(xOf(id)).toBe(x);
    expect(progress.validBondsFormed).toBe(1);
  });
});
