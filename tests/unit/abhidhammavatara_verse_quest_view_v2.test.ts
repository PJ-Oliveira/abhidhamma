// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHECKPOINTS, checkpointVerses, createEmptyVerseQuest, parseVerseBank, verseWords } from "../../src/abhidhammavatara/verse-quest-engine.js";
import { allTetradItems, tetradKey, tetradTile } from "../../src/abhidhammavatara/tetrad-engine.js";
import { mulberry32 } from "../../src/abhidhammavatara/synthesis-challenge.js";
import { AvataraVerseQuestView, type VerseQuestRenderOptions } from "../../src/abhidhammavatara/verse-quest-view.js";
import type { VerseQuestProgress, VerseState } from "../../src/abhidhammavatara/verse-quest-types.js";

const BANK = parseVerseBank(JSON.parse(readFileSync("data/srs/abhidhammavatara_verses.json", "utf-8")))!;
const NOW = new Date(2026, 0, 10, 12, 0, 0).getTime();
const DAY = 86_400_000;
const LABELS = { 1: "1. Cittaniddeso", 2: "2. Cetasikaniddeso" };
const st = (level: number, dueAt = NOW - 1000, intervalDays = 3): VerseState => ({
  level, intervalDays, dueAt, lapses: 0, attempts: 1, correct: 1, lastAt: NOW - 1000,
});

describe("verse quest view — confidence, timing, four criteria, checkpoints", () => {
  let host: HTMLElement;
  let progress: VerseQuestProgress;
  let view: AvataraVerseQuestView;
  let lang: "pt" | "en" | "es";
  let updates: number;

  const opts = (over: Partial<VerseQuestRenderOptions> = {}): VerseQuestRenderOptions => ({
    bank: BANK, loadFailed: false, chapterLabels: LABELS, now: NOW, ...over,
  });
  const mount = () =>
    view.render(host, progress, lang, { onUpdate: (n) => { progress = n; updates++; } }, opts());
  const q = <T extends HTMLElement>(s: string) => host.querySelector<T>(s)!;
  const qa = <T extends HTMLElement>(s: string) => [...host.querySelectorAll<T>(s)];

  beforeEach(() => {
    document.body.innerHTML = "";
    host = document.createElement("div");
    document.body.appendChild(host);
    view = new AvataraVerseQuestView();
    progress = createEmptyVerseQuest(NOW);
    lang = "en";
    updates = 0;
    vi.spyOn(Math, "random").mockImplementation(mulberry32(5));
  });
  afterEach(() => vi.restoreAllMocks());

  it("confidence buttons toggle in place and do not erase typed text", () => {
    progress = { ...progress, verses: { "1": st(4) }, daily: { ...progress.daily, newStarted: 99 } };
    mount();
    q("[data-vq-start]").click();
    q<HTMLTextAreaElement>("[data-vq-typed]").value = "half typed words";
    q('[data-vq-conf="sure"]').click();
    expect(q('[data-vq-conf="sure"]').getAttribute("aria-pressed")).toBe("true");
    expect(q('[data-vq-conf="unsure"]').getAttribute("aria-pressed")).toBe("false");
    expect(q<HTMLTextAreaElement>("[data-vq-typed]").value).toBe("half typed words");
    q('[data-vq-conf="guess"]').click();
    expect(q('[data-vq-conf="guess"]').getAttribute("aria-pressed")).toBe("true");
  });

  it("a wrong answer given with certainty shows the hypercorrection note; a right one does not", () => {
    progress = { ...progress, verses: { "1": st(4) }, daily: { ...progress.daily, newStarted: 99 } };
    mount();
    q("[data-vq-start]").click();
    q('[data-vq-conf="sure"]').click();
    q("[data-vq-giveup]").click();
    expect(q("[data-vq-feedback]").textContent).toContain("hypercorrection");
    expect(progress.calibration.sure).toEqual({ n: 1, correct: 0 });
    expect(progress.timing["5"]!.n).toBe(1); // verse at level 4 is asked at exercise 5
  });

  it("a right answer given with certainty is recorded as correct under 'sure'", () => {
    progress = { ...progress, verses: { "1": st(3) }, daily: { ...progress.daily, newStarted: 99 } };
    mount();
    q("[data-vq-start]").click();
    q('[data-vq-conf="sure"]').click();
    q<HTMLTextAreaElement>("[data-vq-typed]").value = verseWords(BANK[0]!).join(" ");
    q("[data-vq-check]").click();
    expect(q("[data-vq-feedback]").textContent).not.toContain("hypercorrection");
    expect(progress.calibration.sure).toEqual({ n: 1, correct: 1 });
  });

  it("the confidence group is gone once an exercise is answered", () => {
    progress = { ...progress, verses: { "1": st(1) }, daily: { ...progress.daily, newStarted: 99 } };
    mount();
    q("[data-vq-start]").click();
    expect(qa("[data-vq-conf]")).toHaveLength(3);
    q("[data-vq-giveup]").click();
    expect(host.querySelector("[data-vq-conf]")).toBeNull();
  });

  it("home shows the calibration and timing lines; checkpoints are locked until ready", () => {
    progress = {
      ...progress,
      calibration: { sure: { n: 4, correct: 3 }, unsure: { n: 0, correct: 0 }, guess: { n: 0, correct: 0 } },
      timing: { "1": { n: 2, ms: 4000 } },
    };
    mount();
    expect(host.textContent).toContain("Wrong while sure: 1 of 4");
    expect(host.textContent).toContain("25%");
    expect(host.textContent).toContain("1: 2.0 s");
    expect(q<HTMLButtonElement>("[data-vq-checkpoint='A']").disabled).toBe(true);
    expect(host.textContent).toContain("Locked: 0 of");
  });

  it("calibration copy before any sure answer", () => {
    mount();
    expect(host.textContent).toContain("No 'sure' answers yet.");
    expect(host.textContent).toContain("Mean time: no answers yet");
  });

  it("the four-criteria session: choose mode for new items, typed mode after a pass, summary with the count", () => {
    mount();
    q("[data-vq-tetrad]").click();
    expect(host.querySelector(".av-vq-play")).not.toBeNull();
    expect(q("[data-vq-step]") ?? host.textContent).toBeTruthy();
    expect(qa("[data-tt-choice]")).toHaveLength(4);
    expect(host.textContent).toContain("Four criteria (170 realities)");
    q('[data-tt-choice="0"]').click();
    expect(qa("[data-tt-choice]").every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
    expect(host.querySelector("[data-tt-feedback]")).not.toBeNull();
    expect(updates).toBeGreaterThan(0);
    expect(Object.keys(progress.tetrads)).toHaveLength(1);
    expect(progress.timing.tetrad!.n).toBe(1);
    // the other nine items are new (choose mode): finish the first, then answer each with the first choice
    q("[data-tt-next]").click();
    for (let i = 0; i < 9; i++) {
      q('[data-tt-choice="0"]').click();
      q("[data-tt-next]").click();
    }
    expect(host.querySelector("[data-tt-summary]")).not.toBeNull();
    expect(q("[data-tt-summary]").textContent).toMatch(/of 10 correct/);
    view.render(host, progress, "en", { onUpdate: () => undefined }, opts());
    expect(host.querySelector("[data-tt-summary]")).not.toBeNull();
    q("[data-vq-home]").click();
    expect(host.textContent).toContain("Checkpoints");
  });

  it("four-criteria typed recall: a learned item asks for the Pāli term; a correct spelling passes", () => {
    const item = allTetradItems()[0]!;
    progress = { ...progress, tetrads: { [item.key]: st(1, NOW - 1000, 0) }, daily: { ...progress.daily } };
    mount();
    q("[data-vq-tetrad]").click();
    const first = q("[data-tt-input]") ? item : allTetradItems().find((it) => it.key === item.key)!;
    expect(first).toBeDefined();
    const input = q<HTMLInputElement>("[data-tt-input]");
    expect(input).not.toBeNull();
    input.value = tetradTile(item).edges[item.side].paliLabel;
    q("[data-tt-check]").click();
    expect(q("[data-tt-feedback]").textContent).toContain("Correct!");
    expect(progress.tetrads[item.key]!.level).toBe(3);
  });

  it("a typed four-criteria answer that is wrong shows the right term", () => {
    const item = allTetradItems()[0]!;
    progress = { ...progress, tetrads: { [item.key]: st(1, NOW - 1000, 0) } };
    mount();
    q("[data-vq-tetrad]").click();
    q<HTMLInputElement>("[data-tt-input]").value = "nada";
    q("[data-tt-check]").click();
    expect(q("[data-tt-feedback]").textContent).toContain("Not yet.");
    expect(q("[data-tt-feedback]").textContent).toContain(tetradTile(item).edges[item.side].paliLabel);
    // a miss at typed recall sends the item back to choose mode (level 0)
    expect(progress.tetrads[item.key]!.level).toBe(0);
  });

  it("nothing due and nothing new: a message instead of a session", () => {
    const all = allTetradItems();
    progress = { ...progress, tetrads: Object.fromEntries(all.map((it) => [it.key, st(3, NOW + 86_400_000, 14)])) };
    mount();
    q("[data-vq-tetrad]").click();
    expect(host.querySelector(".av-vq-play")).toBeNull();
    expect(host.textContent).toContain("Nothing to train right now.");
  });

  it("a checkpoint opens when ready, runs 10 items, and reports pass or fail on the summary", () => {
    const a = CHECKPOINTS[0]!;
    const inRange = checkpointVerses(BANK, a);
    progress = { ...progress, verses: Object.fromEntries(inRange.map((v) => [String(v.n), st(3)])) };
    mount();
    expect(q<HTMLButtonElement>("[data-vq-checkpoint='A']").disabled).toBe(false);
    q("[data-vq-checkpoint='A']").click();
    expect(q("[data-vq-step]").textContent).toBe("Question 1 of 10");
    for (let i = 0; i < 10; i++) {
      q("[data-vq-giveup]").click();
      q("[data-vq-next]").click();
    }
    expect(q("[data-vq-checkpoint-result]").textContent).toContain("not reached (0%)");
    expect(progress.checkpoints.A).toMatchObject({ passed: false, score: 0 });
    q("[data-vq-home]").click();
    expect(host.textContent).toContain("✕ Checkpoint not reached (0%)");
  });

  it("a passed checkpoint is shown as passed", () => {
    const a = CHECKPOINTS[0]!;
    const inRange = checkpointVerses(BANK, a);
    progress = { ...progress, verses: Object.fromEntries(inRange.map((v) => [String(v.n), st(3)])) };
    mount();
    q("[data-vq-checkpoint='A']").click();
    for (let i = 0; i < 10; i++) {
      const ex = host.querySelector("[data-vq-typed]");
      if (ex) {
        const n = Number(host.querySelector("[data-vq-verse]")!.getAttribute("data-vq-verse"));
        (ex as HTMLTextAreaElement).value = verseWords(BANK[n - 1]!).slice(1).join(" ");
        q("[data-vq-check]").click();
      } else {
        const n = Number(host.querySelector("[data-vq-verse]")!.getAttribute("data-vq-verse"));
        const right = BANK[n - 1]!.tr.en;
        qa<HTMLButtonElement>("[data-vq-meaning]").find((b) => b.textContent === right)?.click();
      }
      q("[data-vq-next]").click();
    }
    expect(q("[data-vq-checkpoint-result]").textContent).toContain("passed");
    expect(progress.checkpoints.A!.passed).toBe(true);
  });

  it("checkpoint B in Portuguese and Spanish, and a checkpoint with nothing learned starts nothing", () => {
    lang = "pt";
    progress = { ...progress, verses: Object.fromEntries(BANK.map((v) => [String(v.n), st(3)])) };
    mount();
    expect(host.textContent).toContain("Checkpoints");
    expect(host.textContent).toContain("B · Tratado completo");
    lang = "es";
    mount();
    expect(host.textContent).toContain("Checkpoints");
    expect(host.textContent).toContain("Disponible");
    // A is the one reported as "Liberado/Disponible"; starting B when nothing in the range is learned is ignored
    const emptyProgress = createEmptyVerseQuest(NOW);
    progress = emptyProgress;
    mount();
    q<HTMLButtonElement>("[data-vq-checkpoint='B']").disabled = false;
    q("[data-vq-checkpoint='B']").click();
    expect(host.querySelector(".av-vq-play")).toBeNull();
  });

  it("four-criteria keys are the same form the engine stores", () => {
    expect(tetradKey("ct_01", "top")).toBe("ct_01:top");
    expect(mulberry32(1)()).toBeLessThan(1);
    expect(CHECKPOINTS.map((c) => c.id)).toEqual(["A", "B"]);
  });
});

describe("verse quest view — every state in every language", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    vi.spyOn(Math, "random").mockImplementation(mulberry32(8));
  });
  afterEach(() => vi.restoreAllMocks());

  it.each(["pt", "en", "es"] as const)("renders calibration, timing, four criteria, checkpoints and their results (%s)", (lang) => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const view = new AvataraVerseQuestView();
    const q = <T extends HTMLElement>(s: string) => host.querySelector<T>(s)!;
    const render = (p: VerseQuestProgress) => view.render(host, p, lang, { onUpdate: () => undefined }, { bank: BANK, loadFailed: false, chapterLabels: LABELS, now: NOW });

    // empty learner: "no answers yet" copy and locked checkpoints
    render(createEmptyVerseQuest(NOW));
    expect(host.textContent!.length).toBeGreaterThan(200);
    expect(q<HTMLButtonElement>("[data-vq-checkpoint='A']").disabled).toBe(true);

    // a learner with calibration, timing, due four-criteria items and both checkpoints decided
    const a = CHECKPOINTS[0]!;
    const inRange = checkpointVerses(BANK, a);
    const items = allTetradItems();
    const rich: VerseQuestProgress = {
      ...createEmptyVerseQuest(NOW),
      calibration: { sure: { n: 4, correct: 3 }, unsure: { n: 1, correct: 1 }, guess: { n: 1, correct: 0 } },
      timing: { "1": { n: 2, ms: 3000 }, tetrad: { n: 2, ms: 5000 } },
      verses: Object.fromEntries(inRange.map((v) => [String(v.n), st(3)])),
      tetrads: { [items[0]!.key]: st(1, NOW - 1000, 0), [items[1]!.key]: st(3, NOW + DAY) },
      checkpoints: { A: { passed: true, score: 0.95, at: NOW }, B: { passed: false, score: 0.4, at: NOW } },
    };
    render(rich);
    expect(q("[data-vq-checkpoint='A']").closest("li")!.textContent!.length).toBeGreaterThan(10);
    expect(q("[data-vq-checkpoint='B']").closest("li")!.textContent!.length).toBeGreaterThan(10);
    expect(host.textContent).toMatch(/95%|95/);
    expect(host.textContent).toMatch(/40%/);
    // the four-criteria session and its summary in this language
    q("[data-vq-tetrad]").click();
    expect(q(".av-vq-help").textContent!.length).toBeGreaterThan(10);
    // the first item was learned above, so it is asked in typed recall: answer it, then one more by choice
    expect(q("[data-tt-input]")).not.toBeNull();
    q<HTMLInputElement>("[data-tt-input]").value = "zz";
    q("[data-tt-check]").click();
    expect(host.querySelector("[data-tt-feedback]")).not.toBeNull();
    q("[data-tt-next]").click();
    q('[data-tt-choice="0"]').click();
    expect(host.querySelector("[data-tt-feedback]")).not.toBeNull();
    view.render(host, rich, lang, { onUpdate: () => undefined }, { bank: BANK, loadFailed: false, chapterLabels: LABELS, now: NOW });
    // a re-render in the middle of a four-criteria session keeps the session
    expect(host.querySelector("[data-tt-feedback]")).not.toBeNull();
    // finish the session in this language to see its summary
    q("[data-tt-next]").click();
    for (let i = 0; i < 8; i++) {
      const choice = host.querySelector<HTMLButtonElement>('[data-tt-choice="0"]');
      if (choice) choice.click();
      else {
        q<HTMLInputElement>("[data-tt-input]").value = "zz";
        q("[data-tt-check]").click();
      }
      q("[data-tt-next]").click();
    }
    expect(host.querySelector("[data-tt-summary]")!.textContent!.length).toBeGreaterThan(3);
  });
});
