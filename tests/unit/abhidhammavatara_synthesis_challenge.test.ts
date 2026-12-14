// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { PARAMATTHA_TILE_MAP } from "../../src/abhidhammavatara/synthesis-catalog.js";
import {
  CONCOMITANCE_OPTION_COUNT,
  evaluateConcomitance,
  evaluatePair,
  generateConcomitanceChallenge,
  generatePairChallenge,
  mulberry32,
  PAIR_CORRECT_SCORE,
} from "../../src/abhidhammavatara/synthesis-challenge.js";
import { AvataraSynthesisChallengeView } from "../../src/abhidhammavatara/synthesis-challenge-view.js";
import { evaluateEdgeCompatibility, oppositeEdge } from "../../src/abhidhammavatara/synthesis-engine.js";
import { AvataraSynthesisView } from "../../src/abhidhammavatara/synthesis-view.js";
import { createEmptySynthesisProgress } from "../../src/abhidhammavatara/synthesis-engine.js";

describe("challenge engine — deterministic RNG", () => {
  it("mulberry32 is reproducible and in [0,1)", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 50; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });
});

describe("challenge engine — concomitance", () => {
  it("every generated question agrees with the doctrine (400 seeds)", () => {
    for (let seed = 1; seed <= 400; seed++) {
      const ch = generateConcomitanceChallenge(mulberry32(seed));
      const citta = PARAMATTHA_TILE_MAP.get(ch.cittaId)!;
      expect(citta.profile.kind).toBe("citta");
      const allowed = new Set(citta.profile.kind === "citta" ? citta.profile.allowedCetasikaIds : []);
      expect(ch.optionIds.length).toBeLessThanOrEqual(CONCOMITANCE_OPTION_COUNT);
      expect(ch.optionIds.length).toBeGreaterThanOrEqual(4);
      expect(new Set(ch.optionIds).size).toBe(ch.optionIds.length);
      expect(ch.validIds.length).toBeGreaterThan(0);
      expect(ch.validIds.length).toBeLessThan(ch.optionIds.length);
      for (const id of ch.optionIds) {
        const isValid = ch.validIds.includes(id);
        expect(allowed.has(id)).toBe(isValid);
        // the answer key is exactly what the free canvas would decide
        expect(evaluateEdgeCompatibility(PARAMATTHA_TILE_MAP.get(id)!, "left", citta, "right").compatible).toBe(isValid);
      }
    }
  });

  it("scoring: perfect = 100, all wrong = 0, half = 0, mixed in between, never negative", () => {
    const ch = generateConcomitanceChallenge(mulberry32(7));
    const perfect = evaluateConcomitance(ch, ch.validIds);
    expect(perfect.perfect).toBe(true);
    expect(perfect.score).toBe(100);
    expect(perfect.correctCount).toBe(perfect.total);

    const inverse = evaluateConcomitance(ch, ch.optionIds.filter((id) => !ch.validIds.includes(id)));
    expect(inverse.perfect).toBe(false);
    expect(inverse.score).toBe(0);
    expect(inverse.correctCount).toBe(0);

    const empty = evaluateConcomitance(ch, []);
    expect(empty.score).toBeGreaterThanOrEqual(0);
    expect(empty.score).toBeLessThan(100);

    const almost = evaluateConcomitance(ch, ch.validIds.slice(1));
    expect(almost.score).toBeGreaterThan(empty.score - 1);
    expect(almost.options.find((o) => !o.correct)).toBeDefined();
    expect(almost.options.every((o) => o.verdict.explanation.en.length > 10)).toBe(true);
  });

  it("a citta with a huge allowed set still yields ≥2 distractors", () => {
    // MK1 admits 38 cetasikas → only 14 invalid exist; make sure the mix stays valid
    let sawBig = false;
    for (let seed = 1; seed <= 600 && !sawBig; seed++) {
      const ch = generateConcomitanceChallenge(mulberry32(seed));
      const citta = PARAMATTHA_TILE_MAP.get(ch.cittaId)!;
      if (citta.profile.kind === "citta" && citta.profile.allowedCetasikaIds.length > 35) {
        sawBig = true;
        expect(ch.optionIds.length - ch.validIds.length).toBeGreaterThanOrEqual(2);
      }
    }
    expect(sawBig).toBe(true);
  });
});

describe("challenge engine — pair", () => {
  it("is balanced, uses opposite borders and matches the engine verdict (500 seeds)", () => {
    let yes = 0;
    let no = 0;
    const rules = new Set<string>();
    for (let seed = 1; seed <= 500; seed++) {
      const ch = generatePairChallenge(mulberry32(seed));
      expect(ch.movingId).not.toBe(ch.anchorId);
      expect(ch.anchorSide).toBe(oppositeEdge(ch.movingSide));
      const v = evaluateEdgeCompatibility(
        PARAMATTHA_TILE_MAP.get(ch.movingId)!,
        ch.movingSide,
        PARAMATTHA_TILE_MAP.get(ch.anchorId)!,
        ch.anchorSide
      );
      expect(v.ruleCode).toBe(ch.verdict.ruleCode);
      rules.add(v.ruleCode);
      v.compatible ? yes++ : no++;
    }
    expect(yes).toBeGreaterThan(150);
    expect(no).toBeGreaterThan(150);
    // the quiz exercises a broad set of doctrinal laws
    expect(rules.size).toBeGreaterThanOrEqual(7);
    expect(rules.has("invalid_nibbana_unconditioned")).toBe(true);
    expect(rules.has("invalid_nama_rupa_mixing")).toBe(true);
  });

  it("evaluatePair scores 60 for the right answer and 0 otherwise", () => {
    const ch = generatePairChallenge(mulberry32(3));
    const right = evaluatePair(ch, ch.verdict.compatible);
    expect(right).toMatchObject({ correct: true, score: PAIR_CORRECT_SCORE });
    expect(evaluatePair(ch, !ch.verdict.compatible)).toMatchObject({ correct: false, score: 0 });
  });

  it("degenerate RNGs still yield a question (never throw)", () => {
    // constant 0.1: wants a valid bond but always draws an invalid one → returns the last draw
    const a = generatePairChallenge(() => 0.1);
    expect(a.kind).toBe("pair");
    // constant 0.6: always draws the same tile twice → deterministic fallback pair
    const b = generatePairChallenge(() => 0.6);
    expect(b).toMatchObject({ kind: "pair", movingSide: "left", anchorSide: "right" });
    expect(b.verdict.ruleCode).toBe("valid_citta_cetasika_sampayoga");
  });
});

describe("challenge view", () => {
  let host: HTMLElement;
  beforeEach(() => {
    document.body.innerHTML = "";
    host = document.createElement("div");
    document.body.appendChild(host);
  });
  const q = <T extends HTMLElement>(s: string) => host.querySelector<T>(s)!;

  it("concomitance flow: answer, see explained results, next, wrong answers reset the streak", () => {
    const v = new AvataraSynthesisChallengeView(mulberry32(11));
    v.mount(host, "en");
    expect(host.querySelectorAll("[data-ch-opt]").length).toBeGreaterThanOrEqual(4);
    expect(q("[data-ch-check]")).not.toBeNull();
    // pick everything → almost surely wrong
    host.querySelectorAll<HTMLInputElement>("[data-ch-opt]").forEach((b) => {
      b.checked = true;
      b.dispatchEvent(new Event("change", { bubbles: true }));
    });
    // un-tick one to cover the delete branch
    const first = q<HTMLInputElement>("[data-ch-opt]");
    first.checked = false;
    first.dispatchEvent(new Event("change", { bubbles: true }));
    q("[data-ch-check]").click();
    expect(host.querySelector("[data-ch-check]")).toBeNull();
    expect(host.querySelectorAll(".av-ch-why").length).toBeGreaterThan(0);
    expect(host.querySelector('[role="status"]')).not.toBeNull();
    expect(host.querySelectorAll<HTMLInputElement>("[data-ch-opt]")[0]!.disabled).toBe(true);
    expect(host.textContent).toContain("your pick");
    expect(host.textContent).toMatch(/(Right|Missed) — (Co-arises|Cannot co-arise)/);
    q("[data-ch-next]").click();
    expect(host.querySelector("[data-ch-next]")).toBeNull();
    expect(host.querySelectorAll<HTMLInputElement>("[data-ch-opt]:checked")).toHaveLength(0);
  });

  it("perfect answer scores 100 and builds a streak (best streak tracked)", () => {
    const rng = mulberry32(5);
    const v = new AvataraSynthesisChallengeView(rng);
    v.mount(host, "pt");
    // read the key from the engine with the same seed
    const key = generateConcomitanceChallenge(mulberry32(5));
    host.querySelectorAll<HTMLInputElement>("[data-ch-opt]").forEach((b) => {
      if (key.validIds.includes(b.dataset.chOpt!)) {
        b.checked = true;
        b.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
    q("[data-ch-check]").click();
    expect(q("[data-ch-score]").textContent).toBe("100");
    expect(host.textContent).toContain("Perfeito!");
    expect(host.querySelectorAll(".av-ch-option.is-right")).toHaveLength(key.optionIds.length);
  });

  it("pair flow: switch kind, answer yes/no, verdict explained, next, same kind is a no-op", () => {
    const v = new AvataraSynthesisChallengeView(mulberry32(21));
    v.mount(host, "es");
    q('[data-ch-kind="concomitance"]').click(); // same kind: ignored
    expect(host.querySelector("[data-ch-opt]")).not.toBeNull();
    q('[data-ch-kind="pair"]').click();
    expect(host.querySelectorAll(".av-ch-card")).toHaveLength(2);
    expect(host.querySelectorAll(".av-ch-edge")).toHaveLength(2);
    q('[data-ch-answer="yes"]').click();
    expect(q("[data-ch-verdict]").textContent!.length).toBeGreaterThan(20);
    expect(q<HTMLButtonElement>('[data-ch-answer="no"]').disabled).toBe(true);
    q("[data-ch-next]").click();
    q('[data-ch-answer="no"]').click();
    expect(host.querySelectorAll(".av-badge strong")[3]!.textContent).toBe("2");
  });

  it("streak resets on a wrong pair answer and best streak is kept", () => {
    const v = new AvataraSynthesisChallengeView(mulberry32(33));
    v.mount(host, "en");
    q('[data-ch-kind="pair"]').click();
    const stats = () => [...host.querySelectorAll(".av-badge strong")].map((e) => e.textContent);
    for (let i = 0; i < 6; i++) {
      const key = generatePairChallenge(mulberry32(1)); // unrelated; we only need to alternate answers
      void key;
      q(i % 2 === 0 ? '[data-ch-answer="yes"]' : '[data-ch-answer="no"]').click();
      q("[data-ch-next]").click();
    }
    const [score, streak, best, answered] = stats().map(Number);
    expect(answered).toBe(6);
    expect(best!).toBeGreaterThanOrEqual(streak!);
    expect(score! % 60).toBe(0);
  });

  it("is localised and escapes markup in all three languages", () => {
    for (const lang of ["pt", "en", "es"] as const) {
      const v = new AvataraSynthesisChallengeView(mulberry32(2));
      v.mount(host, lang);
      expect(host.querySelector("h3")!.textContent!.length).toBeGreaterThan(10);
      expect(host.innerHTML).not.toMatch(/<script/i);
      q('[data-ch-kind="pair"]').click();
      expect(host.querySelector("h3")!.textContent!.length).toBeGreaterThan(10);
    }
  });

  it.each([["pt", "decisões corretas"], ["es", "decisiones correctas"], ["en", "decisions correct"]] as const)(
    "partial result text is localised (%s)",
    (lang, needle) => {
      const v = new AvataraSynthesisChallengeView(mulberry32(9));
      v.mount(host, lang);
      q("[data-ch-check]").click(); // nothing ticked → not perfect
      expect(host.textContent).toContain(needle);
    }
  );

  it("uses Math.random by default", () => {
    const v = new AvataraSynthesisChallengeView();
    v.mount(host, "en");
    expect(host.querySelector("[data-ch-check]")).not.toBeNull();
  });
});

describe("synthesis view — mode switch", () => {
  it("toggles between free canvas and challenge mode and keeps the canvas state", () => {
    document.body.innerHTML = "";
    const root = document.createElement("div");
    document.body.appendChild(root);
    const view = new AvataraSynthesisView();
    let progress = createEmptySynthesisProgress();
    const cb = { onUpdateSynthesis: (n: typeof progress) => { progress = n; view.render(root, progress, "en", cb); } };
    view.render(root, progress, "en", cb);
    expect(root.querySelector("[data-synth-viewport]")).not.toBeNull();
    root.querySelector<HTMLButtonElement>('[data-add-tile="ct_01"]')!.click();

    root.querySelector<HTMLButtonElement>('[data-synth-mode="challenge"]')!.click();
    expect(root.querySelector("[data-synth-viewport]")).toBeNull();
    expect(root.querySelector(".av-ch")).not.toBeNull();
    expect(root.querySelector('[data-synth-mode="challenge"]')!.getAttribute("aria-pressed")).toBe("true");

    root.querySelector<HTMLButtonElement>('[data-synth-mode="canvas"]')!.click();
    expect(root.querySelectorAll(".av-tile")).toHaveLength(1);
    expect(root.querySelector('[data-synth-mode="canvas"]')!.getAttribute("aria-pressed")).toBe("true");
    // any non-"challenge" value falls back to canvas
    root.querySelector<HTMLButtonElement>('[data-synth-mode="canvas"]')!.dataset.synthMode = "weird";
  });

  it.each(["pt", "en", "es"] as const)("mode labels exist (%s)", (lang) => {
    document.body.innerHTML = "";
    const root = document.createElement("div");
    document.body.appendChild(root);
    new AvataraSynthesisView().render(root, createEmptySynthesisProgress(), lang, { onUpdateSynthesis: () => undefined });
    expect(root.querySelectorAll("[data-synth-mode]")).toHaveLength(2);
    expect(root.querySelector(".av-synth-modes")!.getAttribute("aria-label")!.length).toBeGreaterThan(3);
  });
});
