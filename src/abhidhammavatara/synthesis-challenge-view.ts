import { PARAMATTHA_TILE_MAP } from "./synthesis-catalog.js";
import {
  evaluateConcomitance,
  evaluatePair,
  generateConcomitanceChallenge,
  generatePairChallenge,
  type Challenge,
  type ConcomitanceResult,
  type PairResult,
  type Rng,
} from "./synthesis-challenge.js";
import type { ParamatthaTileSpec, TileEdgeSide } from "./synthesis-types.js";
import type { AvataraLang } from "./types.js";

export type ChallengeKind = "concomitance" | "pair";

interface ChallengeCopy {
  readonly kindConcomitance: string;
  readonly kindPair: string;
  readonly statScore: string;
  readonly statStreak: string;
  readonly statBest: string;
  readonly statAnswered: string;
  readonly concomitanceTitle: (code: string) => string;
  readonly concomitanceHelp: string;
  readonly check: string;
  readonly next: string;
  readonly pairTitle: string;
  readonly pairHelp: string;
  readonly yes: string;
  readonly no: string;
  readonly touching: string;
  readonly correct: string;
  readonly wrong: string;
  readonly perfect: string;
  readonly partial: (c: number, t: number) => string;
  readonly points: (n: number) => string;
  readonly validMark: string;
  readonly invalidMark: string;
  readonly yourPick: string;
  readonly markRight: string;
  readonly markWrong: string;
  readonly border: Readonly<Record<TileEdgeSide, string>>;
}

const COPY: Readonly<Record<AvataraLang, ChallengeCopy>> = {
  pt: {
    kindConcomitance: "Concomitância (sampayoga)",
    kindPair: "Encaixe de bordas",
    statScore: "Pontos",
    statStreak: "Sequência",
    statBest: "Melhor sequência",
    statAnswered: "Respondidos",
    concomitanceTitle: (c) => `Quais fatores mentais podem co-surgir com a consciência ${c}?`,
    concomitanceHelp: "Marque todos os cetasikas que se associam a este citta (Cap. 2–3). Os demais são impossíveis.",
    check: "Conferir resposta",
    next: "Próximo desafio",
    pairTitle: "As duas bordas em contato formam um vínculo válido?",
    pairHelp: "Considere a direção das bordas, nāma × rūpa, Nibbāna e as exclusões doutrinárias.",
    yes: "Compatível",
    no: "Incompatível",
    touching: "toca",
    correct: "Correto!",
    wrong: "Incorreto.",
    perfect: "Perfeito!",
    partial: (c, t) => `${c} de ${t} decisões corretas.`,
    points: (n) => `+${n} pontos`,
    validMark: "Co-surge",
    invalidMark: "Não co-surge",
    yourPick: "sua escolha",
    markRight: "Acertou",
    markWrong: "Errou",
    border: { top: "Borda superior (Lakkhaṇa)", right: "Borda direita (Rasa)", bottom: "Borda inferior (Paccupaṭṭhāna)", left: "Borda esquerda (Padaṭṭhāna)" },
  },
  en: {
    kindConcomitance: "Concomitance (sampayoga)",
    kindPair: "Border match",
    statScore: "Score",
    statStreak: "Streak",
    statBest: "Best streak",
    statAnswered: "Answered",
    concomitanceTitle: (c) => `Which mental factors can co-arise with consciousness ${c}?`,
    concomitanceHelp: "Tick every cetasika that associates with this citta (Ch. 2–3). The rest are impossible.",
    check: "Check answer",
    next: "Next challenge",
    pairTitle: "Do the two touching borders form a valid bond?",
    pairHelp: "Consider border direction, nāma × rūpa, Nibbāna and the doctrinal exclusions.",
    yes: "Compatible",
    no: "Not compatible",
    touching: "touches",
    correct: "Correct!",
    wrong: "Incorrect.",
    perfect: "Perfect!",
    partial: (c, t) => `${c} of ${t} decisions correct.`,
    points: (n) => `+${n} points`,
    validMark: "Co-arises",
    invalidMark: "Cannot co-arise",
    yourPick: "your pick",
    markRight: "Right",
    markWrong: "Missed",
    border: { top: "Top Border (Lakkhaṇa)", right: "Right Border (Rasa)", bottom: "Bottom Border (Paccupaṭṭhāna)", left: "Left Border (Padaṭṭhāna)" },
  },
  es: {
    kindConcomitance: "Concomitancia (sampayoga)",
    kindPair: "Encaje de bordes",
    statScore: "Puntos",
    statStreak: "Racha",
    statBest: "Mejor racha",
    statAnswered: "Respondidos",
    concomitanceTitle: (c) => `¿Qué factores mentales pueden co-surgir con la conciencia ${c}?`,
    concomitanceHelp: "Marca todos los cetasikas que se asocian con este citta (Cap. 2–3). Los demás son imposibles.",
    check: "Comprobar respuesta",
    next: "Siguiente desafío",
    pairTitle: "¿Los dos bordes en contacto forman un vínculo válido?",
    pairHelp: "Considera la dirección de los bordes, nāma × rūpa, Nibbāna y las exclusiones doctrinales.",
    yes: "Compatible",
    no: "Incompatible",
    touching: "toca",
    correct: "¡Correcto!",
    wrong: "Incorrecto.",
    perfect: "¡Perfecto!",
    partial: (c, t) => `${c} de ${t} decisiones correctas.`,
    points: (n) => `+${n} puntos`,
    validMark: "Co-surge",
    invalidMark: "No co-surge",
    yourPick: "tu elección",
    markRight: "Acertaste",
    markWrong: "Fallaste",
    border: { top: "Borde superior (Lakkhaṇa)", right: "Borde derecho (Rasa)", bottom: "Borde inferior (Paccupaṭṭhāna)", left: "Borde izquierdo (Padaṭṭhāna)" },
  },
};

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export class AvataraSynthesisChallengeView {
  private kind: ChallengeKind = "concomitance";
  private challenge: Challenge;
  private selected = new Set<string>();
  private result: ConcomitanceResult | PairResult | null = null;
  private pairAnswer: boolean | null = null;
  private score = 0;
  private streak = 0;
  private best = 0;
  private answered = 0;

  public constructor(private readonly rng: Rng = Math.random) {
    this.challenge = generateConcomitanceChallenge(this.rng);
  }

  private newChallenge(): void {
    this.selected = new Set();
    this.result = null;
    this.pairAnswer = null;
    this.challenge =
      this.kind === "concomitance" ? generateConcomitanceChallenge(this.rng) : generatePairChallenge(this.rng);
  }

  private record(correct: boolean, points: number): void {
    this.answered += 1;
    this.score += points;
    this.streak = correct ? this.streak + 1 : 0;
    this.best = Math.max(this.best, this.streak);
  }

  public mount(host: HTMLElement, lang: AvataraLang): void {
    const c = COPY[lang];
    host.innerHTML = `
      <section class="av-ch" aria-label="${esc(c.kindConcomitance)} / ${esc(c.kindPair)}">
        <div class="av-ch-top">
          <div class="av-ch-kinds" role="group">
            ${(["concomitance", "pair"] as const)
              .map(
                (k) =>
                  `<button type="button" class="av-btn av-btn-ghost${this.kind === k ? " is-active" : ""}" data-ch-kind="${k}" aria-pressed="${this.kind === k}">${esc(k === "concomitance" ? c.kindConcomitance : c.kindPair)}</button>`
              )
              .join("")}
          </div>
          <div class="av-synth-stats">
            <span class="av-badge">${esc(c.statScore)}: <strong data-ch-score>${this.score}</strong></span>
            <span class="av-badge">${esc(c.statStreak)}: <strong>${this.streak}</strong></span>
            <span class="av-badge">${esc(c.statBest)}: <strong>${this.best}</strong></span>
            <span class="av-badge">${esc(c.statAnswered)}: <strong>${this.answered}</strong></span>
          </div>
        </div>
        ${this.challenge.kind === "concomitance" ? this.concomitanceHtml(this.challenge, lang) : this.pairHtml(this.challenge, lang)}
      </section>
    `;
    this.wire(host, lang);
  }

  private tileCard(tile: ParamatthaTileSpec, lang: AvataraLang, side?: TileEdgeSide): string {
    const edge = side
      ? `<div class="av-ch-edge"><span class="av-insp-edge-lbl">${esc(COPY[lang].border[side])}:</span> <em>${esc(tile.edges[side].paliLabel)}</em> — ${esc(tile.edges[side].attribute[lang])}</div>`
      : "";
    return `
      <div class="av-ch-card" data-cat="${tile.hierarchy.category}">
        <span class="av-tile-code">${esc(tile.code)}</span>
        <strong>${esc(tile.paliName)}</strong>
        <span class="av-ch-gloss">${esc(tile.gloss[lang])}</span>
        ${edge}
      </div>`;
  }

  private concomitanceHtml(ch: Extract<Challenge, { kind: "concomitance" }>, lang: AvataraLang): string {
    const c = COPY[lang];
    const citta = PARAMATTHA_TILE_MAP.get(ch.cittaId)!;
    const res = this.result as ConcomitanceResult | null;
    const options = ch.optionIds
      .map((id) => {
        const tile = PARAMATTHA_TILE_MAP.get(id)!;
        const r = res?.options.find((o) => o.id === id);
        const cls = r ? (r.correct ? " is-right" : " is-wrong") : "";
        const mark = r
          ? `<span class="av-ch-mark">${r.correct ? "✓ " + esc(c.markRight) : "✕ " + esc(c.markWrong)} — ${esc(r.valid ? c.validMark : c.invalidMark)}${r.selected ? ` · ${esc(c.yourPick)}` : ""}</span><span class="av-ch-why">${esc(r.verdict.explanation[lang])}</span>`
          : "";
        return `
          <li class="av-ch-option${cls}">
            <label>
              <input type="checkbox" data-ch-opt="${esc(id)}"${this.selected.has(id) ? " checked" : ""}${res ? " disabled" : ""} />
              <span class="av-tile-code">${esc(tile.code)}</span>
              <strong>${esc(tile.paliName)}</strong> <span class="av-ch-gloss">${esc(tile.gloss[lang])}</span>
            </label>
            ${mark}
          </li>`;
      })
      .join("");
    return `
      <h3 class="av-ch-title">${esc(c.concomitanceTitle(citta.code))}</h3>
      <p class="av-ch-help">${esc(c.concomitanceHelp)}</p>
      ${this.tileCard(citta, lang)}
      <ul class="av-ch-options">${options}</ul>
      ${res ? this.feedbackHtml(res.perfect, res.perfect ? c.perfect : c.partial(res.correctCount, res.total), res.score, lang) : ""}
      <div class="av-ch-actions">
        ${res ? `<button type="button" class="av-btn av-btn-primary" data-ch-next>${esc(c.next)}</button>` : `<button type="button" class="av-btn av-btn-primary" data-ch-check>${esc(c.check)}</button>`}
      </div>`;
  }

  private pairHtml(ch: Extract<Challenge, { kind: "pair" }>, lang: AvataraLang): string {
    const c = COPY[lang];
    const a = PARAMATTHA_TILE_MAP.get(ch.movingId)!;
    const b = PARAMATTHA_TILE_MAP.get(ch.anchorId)!;
    const res = this.result as PairResult | null;
    const answerBtn = (yes: boolean): string =>
      `<button type="button" class="av-btn ${yes ? "av-btn-primary" : "av-btn-ghost"}" data-ch-answer="${yes ? "yes" : "no"}"${res ? " disabled" : ""}>${esc(yes ? c.yes : c.no)}</button>`;
    const feedback = res
      ? this.feedbackHtml(res.correct, res.correct ? c.correct : c.wrong, res.score, lang) +
        `<div class="av-synth-feedback ${res.verdict.compatible ? "is-valid" : "is-invalid"}" data-ch-verdict><strong>${res.verdict.compatible ? "✦ " : "✕ "}${esc(res.verdict.title[lang])}</strong><p>${esc(res.verdict.explanation[lang])}</p></div>`
      : "";
    return `
      <h3 class="av-ch-title">${esc(c.pairTitle)}</h3>
      <p class="av-ch-help">${esc(c.pairHelp)}</p>
      <div class="av-ch-pair">
        ${this.tileCard(a, lang, ch.movingSide)}
        <div class="av-ch-touch" aria-hidden="true">${esc(c.touching)}</div>
        ${this.tileCard(b, lang, ch.anchorSide)}
      </div>
      <div class="av-ch-actions">
        ${answerBtn(true)}${answerBtn(false)}
        ${res ? `<button type="button" class="av-btn av-btn-primary" data-ch-next>${esc(c.next)}</button>` : ""}
      </div>
      ${feedback}`;
  }

  private feedbackHtml(ok: boolean, text: string, points: number, lang: AvataraLang): string {
    return `<div class="av-synth-feedback ${ok ? "is-valid" : "is-invalid"}" role="status" aria-live="polite"><strong>${ok ? "✦ " : "✕ "}${esc(text)}</strong> <span>${esc(COPY[lang].points(points))}</span></div>`;
  }

  private wire(host: HTMLElement, lang: AvataraLang): void {
    host.querySelectorAll<HTMLButtonElement>("[data-ch-kind]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const k = btn.dataset.chKind as ChallengeKind;
        if (k === this.kind) return;
        this.kind = k;
        this.newChallenge();
        this.mount(host, lang);
      });
    });

    host.querySelectorAll<HTMLInputElement>("[data-ch-opt]").forEach((box) => {
      box.addEventListener("change", () => {
        const id = box.dataset.chOpt!;
        if (box.checked) this.selected.add(id);
        else this.selected.delete(id);
      });
    });

    host.querySelector("[data-ch-check]")?.addEventListener("click", () => {
      const ch = this.challenge as Extract<Challenge, { kind: "concomitance" }>;
      const res = evaluateConcomitance(ch, [...this.selected]);
      this.result = res;
      this.record(res.perfect, res.score);
      this.mount(host, lang);
    });

    host.querySelectorAll<HTMLButtonElement>("[data-ch-answer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ch = this.challenge as Extract<Challenge, { kind: "pair" }>;
        this.pairAnswer = btn.dataset.chAnswer === "yes";
        const res = evaluatePair(ch, this.pairAnswer);
        this.result = res;
        this.record(res.correct, res.score);
        this.mount(host, lang);
      });
    });

    host.querySelector("[data-ch-next]")?.addEventListener("click", () => {
      this.newChallenge();
      this.mount(host, lang);
    });
  }
}
