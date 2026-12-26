import {
  computeModeSummary,
  evaluateCodanaArena,
  evaluateEkavidhadiMatrix,
  evaluateGathaForge,
  evaluateLakkhanaUpama,
  selectGameQueue,
  type GameEvaluationResult,
} from "./game-engine.js";
import { getAvataraStrings } from "./i18n.js";
import type {
  AvataraDataset,
  AvataraGameMode,
  AvataraLang,
  AvataraProgressSnapshot,
  CodanaArenaChallenge,
  EkavidhadiMatrixChallenge,
  GathaForgeChallenge,
  LakkhanaUpamaChallenge,
} from "./types.js";

export interface GameViewCallbacks {
  readonly onRecordAttempt: (params: {
    challengeId: string;
    mode: AvataraGameMode;
    chapter: number;
    isCorrect: boolean;
    baseScore: number;
  }) => { awardedScore: number; newStreak: number };
  readonly onRecordSession: (session: {
    mode: AvataraGameMode;
    chapterFilter: number | null;
    score: number;
    correct: number;
    total: number;
  }) => void;
  /**
   * Latest progress held by the parent. Attempts and finished matches are saved without redrawing the whole tab,
   * so the snapshot passed to render() goes stale during a match; the lobby and the summary read this instead.
   */
  readonly getProgress?: () => AvataraProgressSnapshot;
}

type GameScreen = "lobby" | "playing" | "summary";

type AnyChallenge =
  | GathaForgeChallenge
  | EkavidhadiMatrixChallenge
  | CodanaArenaChallenge
  | LakkhanaUpamaChallenge;

const MODES: readonly AvataraGameMode[] = [
  "gatha_forge",
  "ekavidhadi_matrix",
  "codana_arena",
  "lakkhana_upama",
];

const MODE_ICONS: Readonly<Record<AvataraGameMode, string>> = {
  gatha_forge: "📜",
  ekavidhadi_matrix: "🔢",
  codana_arena: "⚖️",
  lakkhana_upama: "🪷",
};

function esc(s: string | undefined | null): string {
  if (!s) return "";
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function nl2brEsc(s: string): string {
  return esc(s).replace(/\n/g, "<br/>");
}

const DATE_LOCALES: Readonly<Record<AvataraLang, string>> = { pt: "pt-BR", en: "en", es: "es" };

export class AvataraGameView {
  private screen: GameScreen = "lobby";
  private chapterFilter: number | null = null;
  private activeMode: AvataraGameMode = "gatha_forge";
  private queue: AnyChallenge[] = [];
  private index: number = 0;

  // Per-challenge transient answer selections
  private gathaChosenTokens: string[] = [];
  private gathaChosenTika: number | null = null;
  private singleChoice: number | null = null;
  private codanaFallacyChoice: number | null = null;
  private codanaRefutationChoice: number | null = null;
  private readonly optionOrders = new Map<string, readonly number[]>();
  private lastEvaluation: (GameEvaluationResult & { awardedScore: number; newStreak: number }) | null = null;

  // Current match telemetry
  private sessionScore: number = 0;
  private sessionCorrect: number = 0;
  private sessionBestStreak: number = 0;

  public setChapterFilter(chapter: number | null): void {
    this.chapterFilter = chapter;
    this.screen = "lobby";
  }

  public resetToLobby(): void {
    this.screen = "lobby";
    this.clearStepState();
  }

  /**
   * Order in which the options of a question are shown, drawn once per question. In the data the right
   * answer of most modes comes first, so showing them as stored would give it away.
   */
  private displayOrder(group: string, count: number): readonly number[] {
    const known = this.optionOrders.get(group);
    if (known) return known;
    const order = Array.from({ length: count }, (_, i) => i);
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
    this.optionOrders.set(group, order);
    return order;
  }

  private clearStepState(): void {
    this.optionOrders.clear();
    this.gathaChosenTokens = [];
    this.gathaChosenTika = null;
    this.singleChoice = null;
    this.codanaFallacyChoice = null;
    this.codanaRefutationChoice = null;
    this.lastEvaluation = null;
  }

  private startMode(
    mode: AvataraGameMode,
    dataset: AvataraDataset,
    progress: AvataraProgressSnapshot
  ): void {
    this.activeMode = mode;
    let pool: readonly AnyChallenge[];
    if (mode === "gatha_forge") pool = dataset.games.gathaForge;
    else if (mode === "ekavidhadi_matrix") pool = dataset.games.ekavidhadiMatrix;
    else if (mode === "codana_arena") pool = dataset.games.codanaArena;
    else pool = dataset.games.lakkhanaUpama;

    this.queue = selectGameQueue(pool, progress.game, this.chapterFilter, 6);
    this.index = 0;
    this.sessionScore = 0;
    this.sessionCorrect = 0;
    this.sessionBestStreak = 0;
    this.clearStepState();
    this.screen = "playing";
  }

  public render(
    container: HTMLElement,
    dataset: AvataraDataset,
    progress: AvataraProgressSnapshot,
    lang: AvataraLang,
    callbacks: GameViewCallbacks
  ): void {
    progress = callbacks.getProgress?.() ?? progress;
    if (this.screen === "playing") {
      this.renderPlaying(container, dataset, progress, lang, callbacks);
    } else if (this.screen === "summary") {
      this.renderSummary(container, dataset, progress, lang, callbacks);
    } else {
      this.renderLobby(container, dataset, progress, lang, callbacks);
    }
  }

  private renderLobby(
    container: HTMLElement,
    dataset: AvataraDataset,
    progress: AvataraProgressSnapshot,
    lang: AvataraLang,
    callbacks: GameViewCallbacks
  ): void {
    const s = getAvataraStrings(lang);

    const chapterOptions = [
      `<option value="all"${this.chapterFilter == null ? " selected" : ""}>${esc(s.gameChapterFilterAll)}</option>`,
      ...dataset.chapters.map(
        (ch) =>
          `<option value="${ch.chapter}"${this.chapterFilter === ch.chapter ? " selected" : ""}>${ch.chapter}. ${esc(ch.paliSubhead)} — ${esc(ch.title[lang])}</option>`
      ),
    ].join("");

    const modesHtml = MODES.map((mode) => {
      const sum = computeModeSummary(dataset, progress, mode);
      const pool =
        mode === "gatha_forge"
          ? dataset.games.gathaForge
          : mode === "ekavidhadi_matrix"
            ? dataset.games.ekavidhadiMatrix
            : mode === "codana_arena"
              ? dataset.games.codanaArena
              : dataset.games.lakkhanaUpama;
      const availableInFilter =
        this.chapterFilter == null
          ? pool.length
          : pool.filter((item) => item.chapter === this.chapterFilter).length;

      return `
        <article class="av-game-mode-card" data-mode="${mode}">
          <div class="av-mode-top">
            <span class="av-mode-icon" aria-hidden="true">${MODE_ICONS[mode]}</span>
            <div>
              <h3>${esc(s.gameModeNames[mode])}</h3>
              <span class="av-badge">${availableInFilter} ${esc(availableInFilter === 1 ? s.gameChallengeSingular : s.gameChallengePlural)}</span>
            </div>
          </div>
          <p class="av-mode-desc">${esc(s.gameModeDescriptions[mode])}</p>
          <div class="av-mode-stats">
            <span>🏆 ${esc(s.gameScore)}: <strong>${sum.totalScore}</strong></span>
            <span>✓ ${esc(s.gameMastered)}: <strong>${sum.masteredChallenges}/${sum.totalChallenges}</strong></span>
            <span>🎯 ${esc(s.gameAccuracy)}: <strong>${sum.accuracyPct}%</strong></span>
            <span>🔥 ${esc(s.gameBestStreak)}: <strong>${sum.bestStreak}</strong></span>
          </div>
          <button type="button" class="av-btn av-btn-primary" data-play-mode="${mode}"${availableInFilter === 0 ? " disabled" : ""}>
            ${esc(s.gamePlayBtn)} →
          </button>
        </article>
      `;
    }).join("");

    const historyRows = progress.game.recentSessions
      .slice(0, 8)
      .map((entry) => {
        const pct = entry.total > 0 ? Math.round((entry.correct / entry.total) * 100) : 0;
        const scope = entry.chapterFilter == null ? s.gameChapterFilterAll : `Pariccheda ${entry.chapterFilter}`;
        const dateStr = new Date(entry.playedAt).toLocaleDateString(DATE_LOCALES[lang]);
        return `
          <tr>
            <td>${MODE_ICONS[entry.mode]} ${esc(s.gameModeNames[entry.mode])}</td>
            <td>${esc(scope)}</td>
            <td><strong>${entry.score}</strong></td>
            <td>${entry.correct}/${entry.total} (${pct}%)</td>
            <td>${esc(dateStr)}</td>
          </tr>
        `;
      })
      .join("");

    const historySection =
      historyRows.length > 0
        ? `
          <section class="av-history-section">
            <h3>${esc(s.gameRecentHistory)}</h3>
            <div class="av-table-wrap">
              <table class="av-history-table">
                <tbody>${historyRows}</tbody>
              </table>
            </div>
          </section>
        `
        : "";

    container.innerHTML = `
      <div class="av-game-shell">
        <header class="av-game-lobby-head">
          <div>
            <h2>${esc(s.gameLobbyTitle)}</h2>
            <p>${esc(s.gameLobbySubtitle)}</p>
          </div>
          <label class="av-scope-picker">
            <span>${esc(s.gameChapterFilterLabel)}</span>
            <select class="av-select" data-game-chapter-filter>${chapterOptions}</select>
          </label>
        </header>

        <div class="av-mode-grid">${modesHtml}</div>
        ${historySection}
      </div>
    `;

    container.querySelector<HTMLSelectElement>("[data-game-chapter-filter]")?.addEventListener("change", (e) => {
      const val = (e.target as HTMLSelectElement).value;
      this.chapterFilter = val === "all" ? null : Number(val);
      this.render(container, dataset, progress, lang, callbacks);
    });

    container.querySelectorAll<HTMLButtonElement>("[data-play-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.playMode as AvataraGameMode;
        this.startMode(mode, dataset, progress);
        this.render(container, dataset, progress, lang, callbacks);
      });
    });
  }

  private renderPlaying(
    container: HTMLElement,
    dataset: AvataraDataset,
    progress: AvataraProgressSnapshot,
    lang: AvataraLang,
    callbacks: GameViewCallbacks
  ): void {
    const s = getAvataraStrings(lang);
    // the play button is disabled when the chosen chapter has no challenges, so a queue is never empty here
    const challenge = this.queue[this.index]!;

    let bodyHtml = "";
    if (this.activeMode === "gatha_forge") {
      bodyHtml = this.renderGathaForgeBody(challenge as GathaForgeChallenge, lang);
    } else if (this.activeMode === "ekavidhadi_matrix") {
      bodyHtml = this.renderMatrixBody(challenge as EkavidhadiMatrixChallenge, lang);
    } else if (this.activeMode === "codana_arena") {
      bodyHtml = this.renderCodanaBody(challenge as CodanaArenaChallenge, lang);
    } else {
      bodyHtml = this.renderLakkhanaBody(challenge as LakkhanaUpamaChallenge, lang);
    }

    const submitted = this.lastEvaluation !== null;
    const isLast = this.index >= this.queue.length - 1;

    const feedbackHtml = this.lastEvaluation
      ? `
        <div class="av-feedback-box ${this.lastEvaluation.isCorrect ? "is-correct" : "is-wrong"}">
          <div class="av-feedback-title">
            ${this.lastEvaluation.isCorrect ? "✅" : "⚠️"}
            ${esc(this.lastEvaluation.isCorrect ? s.gameCorrectFeedback : s.gameWrongFeedback)}
            ${this.lastEvaluation.awardedScore > 0 ? ` (+${this.lastEvaluation.awardedScore} pts)` : ""}
          </div>
          <p class="av-feedback-detail">${esc(this.getExplanationText(challenge, lang))}</p>
        </div>
      `
      : "";

    const actionBtn = submitted
      ? `<button type="button" class="av-btn av-btn-accent av-btn-lg" data-action="next-challenge">${esc(isLast ? s.gameFinishBtn : s.gameNextBtn)}</button>`
      : `<button type="button" class="av-btn av-btn-primary av-btn-lg" data-action="submit-answer"${this.canSubmit(challenge) ? "" : " disabled"}>${esc(s.gameSubmitBtn)}</button>`;

    container.innerHTML = `
      <div class="av-game-shell">
        <div class="av-subnav">
          <button type="button" class="av-btn av-btn-ghost" data-action="back-lobby">${esc(s.gameBackToLobby)}</button>
          <div class="av-match-hud">
            <span class="av-badge">${MODE_ICONS[this.activeMode]} ${esc(s.gameModeNames[this.activeMode])}</span>
            <span class="av-badge">Pariccheda ${challenge.chapter}</span>
            <span class="av-badge">${this.index + 1}/${this.queue.length}</span>
            <span class="av-badge">🏆 ${this.sessionScore}</span>
          </div>
        </div>

        <article class="av-arena-card">
          ${bodyHtml}
          ${feedbackHtml}
          <div class="av-arena-footer">${actionBtn}</div>
        </article>
      </div>
    `;

    container.querySelector('[data-action="back-lobby"]')?.addEventListener("click", () => {
      this.resetToLobby();
      this.render(container, dataset, progress, lang, callbacks);
    });

    this.wireChallengeInputs(container, challenge, dataset, progress, lang, callbacks);

    // the button is disabled until canSubmit, and becomes the next button once answered
    container.querySelector('[data-action="submit-answer"]')?.addEventListener("click", () => {
      const evalRes = this.evaluateCurrent(challenge);
      const recorded = callbacks.onRecordAttempt({
        challengeId: challenge.id,
        mode: this.activeMode,
        chapter: challenge.chapter,
        isCorrect: evalRes.isCorrect,
        baseScore: evalRes.baseScore,
      });
      this.lastEvaluation = { ...evalRes, ...recorded };
      this.sessionScore += recorded.awardedScore;
      if (evalRes.isCorrect) this.sessionCorrect += 1;
      if (recorded.newStreak > this.sessionBestStreak) this.sessionBestStreak = recorded.newStreak;
      this.render(container, dataset, progress, lang, callbacks);
    });

    container.querySelector('[data-action="next-challenge"]')?.addEventListener("click", () => {
      if (isLast) {
        callbacks.onRecordSession({
          mode: this.activeMode,
          chapterFilter: this.chapterFilter,
          score: this.sessionScore,
          correct: this.sessionCorrect,
          total: this.queue.length,
        });
        this.screen = "summary";
      } else {
        this.index += 1;
        this.clearStepState();
      }
      this.render(container, dataset, progress, lang, callbacks);
    });
  }

  private renderGathaForgeBody(ch: GathaForgeChallenge, lang: AvataraLang): string {
    const s = getAvataraStrings(lang);
    const locked = this.lastEvaluation !== null;
    let preview = ch.maskedGatha;
    this.gathaChosenTokens.forEach((tok, idx) => {
      preview = preview.replace(`___[${idx + 1}]___`, `【${tok}】`);
    });

    const tokenBtns = ch.tokenOptions
      .map((tok) => {
        const used = this.gathaChosenTokens.includes(tok);
        return `<button type="button" class="av-token-pill${used ? " is-selected" : ""}" data-gatha-token="${esc(tok)}"${locked || used ? " disabled" : ""}>${esc(tok)}</button>`;
      })
      .join("");

    const tikaBtns = this.displayOrder("tika", ch.tikaOptions.length)
      .map((idx) => {
        const opt = ch.tikaOptions[idx]!;
        const selected = this.gathaChosenTika === idx;
        const statusCls = locked
          ? idx === ch.correctTikaIndex
            ? " is-right-opt"
            : selected
              ? " is-wrong-opt"
              : ""
          : selected
            ? " is-selected"
            : "";
        return `<button type="button" class="av-choice-btn${statusCls}" data-gatha-tika="${idx}"${locked ? " disabled" : ""}>${esc(opt[lang])}</button>`;
      })
      .join("");

    return `
      <div class="av-pali-quote av-gatha-preview">${nl2brEsc(locked ? ch.paliGatha : preview)}</div>
      <p class="av-transl-hint">${esc(ch.translation[lang])}</p>

      <div class="av-step-block">
        <div class="av-step-head">
          <strong>${esc(s.gameGathaStepTokens)}</strong>
          ${!locked && this.gathaChosenTokens.length > 0 ? `<button type="button" class="av-link-btn" data-gatha-clear>${esc(s.gameGathaClearTokens)}</button>` : ""}
        </div>
        <div class="av-token-bank">${tokenBtns}</div>
      </div>

      <div class="av-step-block">
        <strong>${esc(s.gameGathaStepTika)}</strong>
        <p class="av-subprompt">${esc(ch.tikaPrompt[lang])}</p>
        <div class="av-choice-list">${tikaBtns}</div>
      </div>
    `;
  }

  private renderMatrixBody(ch: EkavidhadiMatrixChallenge, lang: AvataraLang): string {
    const s = getAvataraStrings(lang);
    const locked = this.lastEvaluation !== null;
    const opts = this.displayOrder("single", ch.options.length)
      .map((idx) => {
        const opt = ch.options[idx]!;
        const selected = this.singleChoice === idx;
        const statusCls = locked
          ? idx === ch.correctIndex
            ? " is-right-opt"
            : selected
              ? " is-wrong-opt"
              : ""
          : selected
            ? " is-selected"
            : "";
        return `<button type="button" class="av-choice-btn${statusCls}" data-single-choice="${idx}"${locked ? " disabled" : ""}>${esc(opt[lang])}</button>`;
      })
      .join("");

    return `
      <div class="av-fold-banner">${esc(ch.foldLabel[lang])}</div>
      <div class="av-pali-quote">${esc(ch.paliContext)}</div>
      <h3 class="av-arena-prompt">${esc(ch.prompt[lang])}</h3>
      <div class="av-choice-list">${opts}</div>
      ${locked ? `<div class="av-formula-box"><strong>${esc(s.gameMatrixFormula)}:</strong> <code>${esc(ch.numericalFormula)}</code></div>` : ""}
    `;
  }

  private renderCodanaBody(ch: CodanaArenaChallenge, lang: AvataraLang): string {
    const s = getAvataraStrings(lang);
    const locked = this.lastEvaluation !== null;

    const fallacyBtns = this.displayOrder("fallacy", ch.fallacyDiagnosisOptions.length)
      .map((idx) => {
        const opt = ch.fallacyDiagnosisOptions[idx]!;
        const selected = this.codanaFallacyChoice === idx;
        const statusCls = locked
          ? idx === ch.correctFallacyIndex
            ? " is-right-opt"
            : selected
              ? " is-wrong-opt"
              : ""
          : selected
            ? " is-selected"
            : "";
        return `<button type="button" class="av-choice-btn${statusCls}" data-codana-fallacy="${idx}"${locked ? " disabled" : ""}>${esc(opt[lang])}</button>`;
      })
      .join("");

    const refutationBtns = this.displayOrder("refutation", ch.refutationOptions.length)
      .map((idx) => {
        const opt = ch.refutationOptions[idx]!;
        const selected = this.codanaRefutationChoice === idx;
        const statusCls = locked
          ? idx === ch.correctRefutationIndex
            ? " is-right-opt"
            : selected
              ? " is-wrong-opt"
              : ""
          : selected
            ? " is-selected"
            : "";
        return `<button type="button" class="av-choice-btn${statusCls}" data-codana-refutation="${idx}"${locked ? " disabled" : ""}>${esc(opt[lang])}</button>`;
      })
      .join("");

    return `
      <h3 class="av-arena-prompt">⚖️ ${esc(ch.debateTitle[lang])}</h3>
      <div class="av-codana-box">
        <div class="av-layer-tag">${esc(s.gameCodanaObjection)}</div>
        <div class="av-pali-quote">${esc(ch.paliObjection)}</div>
        <p>${esc(ch.opponentThesis[lang])}</p>
      </div>
      <div class="av-step-block">
        <strong>${esc(s.gameCodanaStepFallacy)}</strong>
        <div class="av-choice-list">${fallacyBtns}</div>
      </div>
      <div class="av-step-block">
        <strong>${esc(s.gameCodanaStepRefutation)}</strong>
        <div class="av-choice-list">${refutationBtns}</div>
      </div>
      ${locked ? `<div class="av-bridge-box"><strong>${esc(s.gameCodanaAuthority)}:</strong> ${esc(ch.tikaAuthority[lang])}</div>` : ""}
    `;
  }

  private renderLakkhanaBody(ch: LakkhanaUpamaChallenge, lang: AvataraLang): string {
    const locked = this.lastEvaluation !== null;
    const opts = this.displayOrder("single", ch.options.length)
      .map((idx) => {
        const opt = ch.options[idx]!;
        const selected = this.singleChoice === idx;
        const statusCls = locked
          ? idx === ch.correctIndex
            ? " is-right-opt"
            : selected
              ? " is-wrong-opt"
              : ""
          : selected
            ? " is-selected"
            : "";
        return `<button type="button" class="av-choice-btn${statusCls}" data-single-choice="${idx}"${locked ? " disabled" : ""}>${esc(opt[lang])}</button>`;
      })
      .join("");

    return `
      <div class="av-fold-banner">${esc(ch.clueLabel[lang])}</div>
      <div class="av-pali-quote">${esc(ch.paliClue)}</div>
      <p class="av-clue-text">${esc(ch.clueText[lang])}</p>
      <div class="av-choice-list">${opts}</div>
    `;
  }

  private renderSummary(
    container: HTMLElement,
    dataset: AvataraDataset,
    progress: AvataraProgressSnapshot,
    lang: AvataraLang,
    callbacks: GameViewCallbacks
  ): void {
    const s = getAvataraStrings(lang);
    const total = this.queue.length;
    const pct = Math.round((this.sessionCorrect / total) * 100); // the summary only follows at least one challenge

    container.innerHTML = `
      <div class="av-game-shell">
        <div class="av-summary-card">
          <h2>${MODE_ICONS[this.activeMode]} ${esc(s.gameSessionSummary)}</h2>
          <p class="av-summary-mode">${esc(s.gameModeNames[this.activeMode])}</p>
          <div class="av-kpi-strip">
            <div class="av-kpi-card"><span class="av-kpi-label">${esc(s.gameScore)}</span><strong class="av-kpi-val">${this.sessionScore}</strong></div>
            <div class="av-kpi-card"><span class="av-kpi-label">${esc(s.gameAccuracy)}</span><strong class="av-kpi-val">${this.sessionCorrect}/${total} (${pct}%)</strong></div>
            <div class="av-kpi-card"><span class="av-kpi-label">${esc(s.gameBestStreak)}</span><strong class="av-kpi-val">🔥 ${this.sessionBestStreak}</strong></div>
          </div>
          <div class="av-summary-actions">
            <button type="button" class="av-btn av-btn-primary" data-action="replay-mode">${esc(s.gamePlayBtn)}</button>
            <button type="button" class="av-btn av-btn-ghost" data-action="back-lobby">${esc(s.gameBackToLobby)}</button>
          </div>
        </div>
      </div>
    `;

    container.querySelector('[data-action="replay-mode"]')?.addEventListener("click", () => {
      this.startMode(this.activeMode, dataset, progress);
      this.render(container, dataset, progress, lang, callbacks);
    });
    container.querySelector('[data-action="back-lobby"]')?.addEventListener("click", () => {
      this.resetToLobby();
      this.render(container, dataset, progress, lang, callbacks);
    });
  }

  private wireChallengeInputs(
    container: HTMLElement,
    challenge: AnyChallenge,
    dataset: AvataraDataset,
    progress: AvataraProgressSnapshot,
    lang: AvataraLang,
    callbacks: GameViewCallbacks
  ): void {
    if (this.lastEvaluation) return;

    if (this.activeMode === "gatha_forge") {
      const gf = challenge as GathaForgeChallenge;
      container.querySelectorAll<HTMLButtonElement>("[data-gatha-token]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const tok = btn.dataset.gathaToken;
          if (!tok || this.gathaChosenTokens.length >= gf.missingTokens.length) return;
          this.gathaChosenTokens = [...this.gathaChosenTokens, tok];
          this.render(container, dataset, progress, lang, callbacks);
        });
      });
      container.querySelector("[data-gatha-clear]")?.addEventListener("click", () => {
        this.gathaChosenTokens = [];
        this.render(container, dataset, progress, lang, callbacks);
      });
      container.querySelectorAll<HTMLButtonElement>("[data-gatha-tika]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.gathaChosenTika = Number(btn.dataset.gathaTika);
          this.render(container, dataset, progress, lang, callbacks);
        });
      });
    } else if (this.activeMode === "codana_arena") {
      container.querySelectorAll<HTMLButtonElement>("[data-codana-fallacy]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.codanaFallacyChoice = Number(btn.dataset.codanaFallacy);
          this.render(container, dataset, progress, lang, callbacks);
        });
      });
      container.querySelectorAll<HTMLButtonElement>("[data-codana-refutation]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.codanaRefutationChoice = Number(btn.dataset.codanaRefutation);
          this.render(container, dataset, progress, lang, callbacks);
        });
      });
    } else {
      container.querySelectorAll<HTMLButtonElement>("[data-single-choice]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.singleChoice = Number(btn.dataset.singleChoice);
          this.render(container, dataset, progress, lang, callbacks);
        });
      });
    }
  }

  private canSubmit(challenge: AnyChallenge): boolean {
    if (this.activeMode === "gatha_forge") {
      const gf = challenge as GathaForgeChallenge;
      return (
        this.gathaChosenTokens.length === gf.missingTokens.length &&
        this.gathaChosenTika !== null
      );
    }
    if (this.activeMode === "codana_arena") {
      return this.codanaFallacyChoice !== null && this.codanaRefutationChoice !== null;
    }
    return this.singleChoice !== null;
  }

  private evaluateCurrent(challenge: AnyChallenge): GameEvaluationResult {
    if (this.activeMode === "gatha_forge") {
      return evaluateGathaForge(
        challenge as GathaForgeChallenge,
        this.gathaChosenTokens,
        this.gathaChosenTika!
      );
    }
    if (this.activeMode === "ekavidhadi_matrix") {
      return evaluateEkavidhadiMatrix(challenge as EkavidhadiMatrixChallenge, this.singleChoice!);
    }
    if (this.activeMode === "codana_arena") {
      return evaluateCodanaArena(
        challenge as CodanaArenaChallenge,
        this.codanaFallacyChoice!,
        this.codanaRefutationChoice!
      );
    }
    return evaluateLakkhanaUpama(challenge as LakkhanaUpamaChallenge, this.singleChoice!);
  }

  private getExplanationText(challenge: AnyChallenge, lang: AvataraLang): string {
    if (this.activeMode === "codana_arena") {
      return (challenge as CodanaArenaChallenge).tikaAuthority[lang];
    }
    return (
      challenge as GathaForgeChallenge | EkavidhadiMatrixChallenge | LakkhanaUpamaChallenge
    ).explanation[lang];
  }
}
