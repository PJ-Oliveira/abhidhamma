import { CATEGORY_LABELS, PARAMATTHA_TILE_MAP } from "./synthesis-catalog.js";
import { CHALLENGE_KINDS } from "./synthesis-types.js";
import {
  CLASSIFY_CATEGORIES,
  createEmptyChallengeStats,
  evaluateClassify,
  evaluateConcomitance,
  evaluatePair,
  generateClassifyChallenge,
  generateConcomitanceChallenge,
  generatePairChallenge,
  getClassifyDivisionOptions,
  recordChallengeResult,
  summarizeChallengeStats,
  type Challenge,
  type ClassifyResult,
  type ConcomitanceResult,
  type PairResult,
  type Rng,
} from "./synthesis-challenge.js";
import type {
  ChallengeKindId,
  ChallengeStats,
  ParamatthaCategoryId,
  ParamatthaTileSpec,
  TileEdgeSide,
} from "./synthesis-types.js";
import type { AvataraLang } from "./types.js";

export type ChallengeKind = ChallengeKindId;

interface ChallengeCopy {
  readonly kindConcomitance: string;
  readonly kindPair: string;
  readonly kindClassify: string;
  readonly classifyTitle: string;
  readonly classifyHelp: string;
  readonly classifyStep2: string;
  readonly hint: string;
  readonly hintUsed: string;
  readonly correctPath: string;
  readonly statAccuracy: string;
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
    kindClassify: "Classificação rápida",
    classifyTitle: "Em que categoria ontológica esta realidade se enquadra?",
    classifyHelp: "Escolha a categoria (Cap. 1, v. 8) e, depois, a divisão. O código fica oculto de propósito.",
    classifyStep2: "Agora, a qual divisão pertence?",
    hint: "Mostrar dica (vale metade)",
    hintUsed: "dica usada",
    correctPath: "Caminho correto",
    statAccuracy: "Precisão",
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
    kindClassify: "Quick classification",
    classifyTitle: "Which ontological category does this reality belong to?",
    classifyHelp: "Pick the category (Ch. 1, v. 8), then its division. The code is hidden on purpose.",
    classifyStep2: "Now, which division does it belong to?",
    hint: "Show hint (worth half)",
    hintUsed: "hint used",
    correctPath: "Correct path",
    statAccuracy: "Accuracy",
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
    kindClassify: "Clasificación rápida",
    classifyTitle: "¿A qué categoría ontológica pertenece esta realidad?",
    classifyHelp: "Elige la categoría (Cap. 1, v. 8) y luego su división. El código está oculto a propósito.",
    classifyStep2: "Ahora, ¿a qué división pertenece?",
    hint: "Mostrar pista (vale la mitad)",
    hintUsed: "pista usada",
    correctPath: "Camino correcto",
    statAccuracy: "Precisión",
    statScore: "Puntos",
    statStreak: "Racha",
    statBest: "Mejor racha",
    statAnswered: "Respondidos",
    concomitanceTitle: (c) => `¿Qué cetasikas pueden co-surgir con el citta ${c}?`,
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
  private result: ConcomitanceResult | PairResult | ClassifyResult | null = null;
  private pairAnswer: boolean | null = null;
  private classifyCategory: ParamatthaCategoryId | null = null;
  private hintUsed = false;
  private stats: ChallengeStats = createEmptyChallengeStats();
  private onStats: ((next: ChallengeStats) => void) | undefined;

  public constructor(private readonly rng: Rng = Math.random) {
    this.challenge = generateConcomitanceChallenge(this.rng);
  }

  private newChallenge(): void {
    this.selected = new Set();
    this.result = null;
    this.pairAnswer = null;
    this.classifyCategory = null;
    this.hintUsed = false;
    this.challenge =
      this.kind === "concomitance"
        ? generateConcomitanceChallenge(this.rng)
        : this.kind === "pair"
          ? generatePairChallenge(this.rng)
          : generateClassifyChallenge(this.rng);
  }

  private record(correct: boolean, points: number): void {
    this.stats = recordChallengeResult(this.stats, this.kind, correct, points);
    this.onStats?.(this.stats);
  }

  public mount(
    host: HTMLElement,
    lang: AvataraLang,
    stats: ChallengeStats = this.stats,
    onStats?: (next: ChallengeStats) => void
  ): void {
    this.stats = stats;
    if (onStats) this.onStats = onStats;
    const c = COPY[lang];
    const sum = summarizeChallengeStats(this.stats);
    const kindLabel = (k: ChallengeKind): string =>
      k === "concomitance" ? c.kindConcomitance : k === "pair" ? c.kindPair : c.kindClassify;
    const body =
      this.challenge.kind === "concomitance"
        ? this.concomitanceHtml(this.challenge, lang)
        : this.challenge.kind === "pair"
          ? this.pairHtml(this.challenge, lang)
          : this.classifyHtml(this.challenge, lang);
    host.innerHTML = `
      <section class="av-ch" aria-label="${esc(c.kindConcomitance)} / ${esc(c.kindPair)} / ${esc(c.kindClassify)}">
        <div class="av-ch-top">
          <div class="av-ch-kinds" role="group">
            ${CHALLENGE_KINDS.map(
              (k) =>
                `<button type="button" class="av-btn av-btn-ghost${this.kind === k ? " is-active" : ""}" data-ch-kind="${k}" aria-pressed="${this.kind === k}">${esc(kindLabel(k))}</button>`
            ).join("")}
          </div>
          <div class="av-synth-stats">
            <span class="av-badge">${esc(c.statScore)}: <strong data-ch-score>${sum.score}</strong></span>
            <span class="av-badge">${esc(c.statStreak)}: <strong>${this.stats.streak}</strong></span>
            <span class="av-badge">${esc(c.statBest)}: <strong>${this.stats.bestStreak}</strong></span>
            <span class="av-badge">${esc(c.statAnswered)}: <strong>${sum.answered}</strong></span>
            <span class="av-badge">${esc(c.statAccuracy)}: <strong data-ch-accuracy>${sum.answered === 0 ? "—" : Math.round((100 * sum.correct) / sum.answered) + "%"}</strong></span>
          </div>
        </div>
        ${body}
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

  private classifyHtml(ch: Extract<Challenge, { kind: "classify" }>, lang: AvataraLang): string {
    const c = COPY[lang];
    const tile = PARAMATTHA_TILE_MAP.get(ch.tileId)!;
    const res = this.result as ClassifyResult | null;
    const cat = this.classifyCategory;
    const showStep2 = cat !== null && res === null;
    const divisions = cat !== null ? getClassifyDivisionOptions(cat, lang) : [];
    const hint = this.hintUsed || res
      ? `<span class="av-ch-gloss" data-ch-hint-text>${esc(tile.gloss[lang])}${this.hintUsed ? ` (${esc(c.hintUsed)})` : ""}</span>`
      : "";
    const catButtons = CLASSIFY_CATEGORIES.map(
      (k) =>
        `<button type="button" class="av-btn av-btn-ghost" data-ch-cat="${k}"${cat !== null || res ? " disabled" : ""}>${esc(CATEGORY_LABELS[k][lang])}</button>`
    ).join("");
    const divButtons = showStep2
      ? `<p class="av-ch-help">${esc(c.classifyStep2)}</p><div class="av-ch-actions">${divisions
          .map(
            (d) =>
              `<button type="button" class="av-btn av-btn-ghost" data-ch-div="${esc(d.id)}">${esc(d.label)}</button>`
          )
          .join("")}</div>`
      : "";
    const correctDivision = res
      ? (getClassifyDivisionOptions(res.correctCategory, lang).find((d) => d.id === res.correctDivisionId)!.label)
      : "";
    const feedback = res
      ? this.feedbackHtml(res.correct, res.correct ? c.correct : c.wrong, res.score, lang) +
        `<div class="av-synth-feedback ${res.correct ? "is-valid" : "is-invalid"}" data-ch-verdict><strong>${esc(c.correctPath)}:</strong> ${esc(CATEGORY_LABELS[res.correctCategory][lang])} › ${esc(correctDivision)}<p>${esc(tile.sabhavaLakkhana[lang])}</p></div>`
      : "";
    return `
      <h3 class="av-ch-title">${esc(c.classifyTitle)}</h3>
      <p class="av-ch-help">${esc(c.classifyHelp)}</p>
      <div class="av-ch-card" data-ch-classify-card>
        <strong>${esc(tile.paliName)}</strong>
        ${hint}
      </div>
      <div class="av-ch-actions" role="group">${catButtons}</div>
      ${divButtons}
      <div class="av-ch-actions">
        ${res ? `<button type="button" class="av-btn av-btn-primary" data-ch-next>${esc(c.next)}</button>` : `<button type="button" class="av-btn av-btn-ghost" data-ch-hint${this.hintUsed ? " disabled" : ""}>${esc(c.hint)}</button>`}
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

    host.querySelector("[data-ch-hint]")?.addEventListener("click", () => {
      this.hintUsed = true;
      this.mount(host, lang);
    });

    host.querySelectorAll<HTMLButtonElement>("[data-ch-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ch = this.challenge as Extract<Challenge, { kind: "classify" }>;
        const category = btn.dataset.chCat as ParamatthaCategoryId;
        const tile = PARAMATTHA_TILE_MAP.get(ch.tileId)!;
        const divisions = getClassifyDivisionOptions(category, lang);
        this.classifyCategory = category;
        if (category !== tile.hierarchy.category || divisions.length <= 1) {
          // Wrong category ends the round; a single-division category skips step 2.
          const divisionId = category === tile.hierarchy.category ? tile.hierarchy.divisionId : null;
          const res = evaluateClassify(ch, category, divisionId, this.hintUsed);
          this.result = res;
          this.record(res.correct, res.score);
        }
        this.mount(host, lang);
      });
    });

    host.querySelectorAll<HTMLButtonElement>("[data-ch-div]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ch = this.challenge as Extract<Challenge, { kind: "classify" }>;
        const res = evaluateClassify(ch, this.classifyCategory!, btn.dataset.chDiv!, this.hintUsed);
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
