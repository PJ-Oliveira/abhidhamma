import { computeModeSummary, evaluateCodanaArena, evaluateEkavidhadiMatrix, evaluateGathaForge, evaluateLakkhanaUpama, selectGameQueue, } from "./game-engine.js?v=290b8929";
import { getAvataraStrings } from "./i18n.js?v=290b8929";
const MODES = [
    "gatha_forge",
    "ekavidhadi_matrix",
    "codana_arena",
    "lakkhana_upama",
];
const MODE_ICONS = {
    gatha_forge: "📜",
    ekavidhadi_matrix: "🔢",
    codana_arena: "⚖️",
    lakkhana_upama: "🪷",
};
function esc(s) {
    if (!s)
        return "";
    return s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}
function nl2brEsc(s) {
    return esc(s).replace(/\n/g, "<br/>");
}
const DATE_LOCALES = { pt: "pt-BR", en: "en", es: "es" };
export class AvataraGameView {
    screen = "lobby";
    chapterFilter = null;
    activeMode = "gatha_forge";
    queue = [];
    index = 0;
    gathaChosenTokens = [];
    gathaChosenTika = null;
    singleChoice = null;
    codanaFallacyChoice = null;
    codanaRefutationChoice = null;
    optionOrders = new Map();
    lastEvaluation = null;
    sessionScore = 0;
    sessionCorrect = 0;
    sessionBestStreak = 0;
    setChapterFilter(chapter) {
        this.chapterFilter = chapter;
        this.screen = "lobby";
    }
    resetToLobby() {
        this.screen = "lobby";
        this.clearStepState();
    }
    displayOrder(group, count) {
        const known = this.optionOrders.get(group);
        if (known)
            return known;
        const order = Array.from({ length: count }, (_, i) => i);
        for (let i = count - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [order[i], order[j]] = [order[j], order[i]];
        }
        this.optionOrders.set(group, order);
        return order;
    }
    clearStepState() {
        this.optionOrders.clear();
        this.gathaChosenTokens = [];
        this.gathaChosenTika = null;
        this.singleChoice = null;
        this.codanaFallacyChoice = null;
        this.codanaRefutationChoice = null;
        this.lastEvaluation = null;
    }
    startMode(mode, dataset, progress) {
        this.activeMode = mode;
        let pool;
        if (mode === "gatha_forge")
            pool = dataset.games.gathaForge;
        else if (mode === "ekavidhadi_matrix")
            pool = dataset.games.ekavidhadiMatrix;
        else if (mode === "codana_arena")
            pool = dataset.games.codanaArena;
        else
            pool = dataset.games.lakkhanaUpama;
        this.queue = selectGameQueue(pool, progress.game, this.chapterFilter, 6);
        this.index = 0;
        this.sessionScore = 0;
        this.sessionCorrect = 0;
        this.sessionBestStreak = 0;
        this.clearStepState();
        this.screen = "playing";
    }
    render(container, dataset, progress, lang, callbacks) {
        progress = callbacks.getProgress?.() ?? progress;
        if (this.screen === "playing") {
            this.renderPlaying(container, dataset, progress, lang, callbacks);
        }
        else if (this.screen === "summary") {
            this.renderSummary(container, dataset, progress, lang, callbacks);
        }
        else {
            this.renderLobby(container, dataset, progress, lang, callbacks);
        }
    }
    renderLobby(container, dataset, progress, lang, callbacks) {
        const s = getAvataraStrings(lang);
        const chapterOptions = [
            `<option value="all"${this.chapterFilter == null ? " selected" : ""}>${esc(s.gameChapterFilterAll)}</option>`,
            ...dataset.chapters.map((ch) => `<option value="${ch.chapter}"${this.chapterFilter === ch.chapter ? " selected" : ""}>${ch.chapter}. ${esc(ch.paliSubhead)} — ${esc(ch.title[lang])}</option>`),
        ].join("");
        const modesHtml = MODES.map((mode) => {
            const sum = computeModeSummary(dataset, progress, mode);
            const pool = mode === "gatha_forge"
                ? dataset.games.gathaForge
                : mode === "ekavidhadi_matrix"
                    ? dataset.games.ekavidhadiMatrix
                    : mode === "codana_arena"
                        ? dataset.games.codanaArena
                        : dataset.games.lakkhanaUpama;
            const availableInFilter = this.chapterFilter == null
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
        const historySection = historyRows.length > 0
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
        container.querySelector("[data-game-chapter-filter]")?.addEventListener("change", (e) => {
            const val = e.target.value;
            this.chapterFilter = val === "all" ? null : Number(val);
            this.render(container, dataset, progress, lang, callbacks);
        });
        container.querySelectorAll("[data-play-mode]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const mode = btn.dataset.playMode;
                this.startMode(mode, dataset, progress);
                this.render(container, dataset, progress, lang, callbacks);
            });
        });
    }
    renderPlaying(container, dataset, progress, lang, callbacks) {
        const s = getAvataraStrings(lang);
        const challenge = this.queue[this.index];
        let bodyHtml = "";
        if (this.activeMode === "gatha_forge") {
            bodyHtml = this.renderGathaForgeBody(challenge, lang);
        }
        else if (this.activeMode === "ekavidhadi_matrix") {
            bodyHtml = this.renderMatrixBody(challenge, lang);
        }
        else if (this.activeMode === "codana_arena") {
            bodyHtml = this.renderCodanaBody(challenge, lang);
        }
        else {
            bodyHtml = this.renderLakkhanaBody(challenge, lang);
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
            if (evalRes.isCorrect)
                this.sessionCorrect += 1;
            if (recorded.newStreak > this.sessionBestStreak)
                this.sessionBestStreak = recorded.newStreak;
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
            }
            else {
                this.index += 1;
                this.clearStepState();
            }
            this.render(container, dataset, progress, lang, callbacks);
        });
    }
    renderGathaForgeBody(ch, lang) {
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
            const opt = ch.tikaOptions[idx];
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
    renderMatrixBody(ch, lang) {
        const s = getAvataraStrings(lang);
        const locked = this.lastEvaluation !== null;
        const opts = this.displayOrder("single", ch.options.length)
            .map((idx) => {
            const opt = ch.options[idx];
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
    renderCodanaBody(ch, lang) {
        const s = getAvataraStrings(lang);
        const locked = this.lastEvaluation !== null;
        const fallacyBtns = this.displayOrder("fallacy", ch.fallacyDiagnosisOptions.length)
            .map((idx) => {
            const opt = ch.fallacyDiagnosisOptions[idx];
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
            const opt = ch.refutationOptions[idx];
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
    renderLakkhanaBody(ch, lang) {
        const locked = this.lastEvaluation !== null;
        const opts = this.displayOrder("single", ch.options.length)
            .map((idx) => {
            const opt = ch.options[idx];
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
    renderSummary(container, dataset, progress, lang, callbacks) {
        const s = getAvataraStrings(lang);
        const total = this.queue.length;
        const pct = Math.round((this.sessionCorrect / total) * 100);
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
    wireChallengeInputs(container, challenge, dataset, progress, lang, callbacks) {
        if (this.lastEvaluation)
            return;
        if (this.activeMode === "gatha_forge") {
            const gf = challenge;
            container.querySelectorAll("[data-gatha-token]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    const tok = btn.dataset.gathaToken;
                    if (!tok || this.gathaChosenTokens.length >= gf.missingTokens.length)
                        return;
                    this.gathaChosenTokens = [...this.gathaChosenTokens, tok];
                    this.render(container, dataset, progress, lang, callbacks);
                });
            });
            container.querySelector("[data-gatha-clear]")?.addEventListener("click", () => {
                this.gathaChosenTokens = [];
                this.render(container, dataset, progress, lang, callbacks);
            });
            container.querySelectorAll("[data-gatha-tika]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    this.gathaChosenTika = Number(btn.dataset.gathaTika);
                    this.render(container, dataset, progress, lang, callbacks);
                });
            });
        }
        else if (this.activeMode === "codana_arena") {
            container.querySelectorAll("[data-codana-fallacy]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    this.codanaFallacyChoice = Number(btn.dataset.codanaFallacy);
                    this.render(container, dataset, progress, lang, callbacks);
                });
            });
            container.querySelectorAll("[data-codana-refutation]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    this.codanaRefutationChoice = Number(btn.dataset.codanaRefutation);
                    this.render(container, dataset, progress, lang, callbacks);
                });
            });
        }
        else {
            container.querySelectorAll("[data-single-choice]").forEach((btn) => {
                btn.addEventListener("click", () => {
                    this.singleChoice = Number(btn.dataset.singleChoice);
                    this.render(container, dataset, progress, lang, callbacks);
                });
            });
        }
    }
    canSubmit(challenge) {
        if (this.activeMode === "gatha_forge") {
            const gf = challenge;
            return (this.gathaChosenTokens.length === gf.missingTokens.length &&
                this.gathaChosenTika !== null);
        }
        if (this.activeMode === "codana_arena") {
            return this.codanaFallacyChoice !== null && this.codanaRefutationChoice !== null;
        }
        return this.singleChoice !== null;
    }
    evaluateCurrent(challenge) {
        if (this.activeMode === "gatha_forge") {
            return evaluateGathaForge(challenge, this.gathaChosenTokens, this.gathaChosenTika);
        }
        if (this.activeMode === "ekavidhadi_matrix") {
            return evaluateEkavidhadiMatrix(challenge, this.singleChoice);
        }
        if (this.activeMode === "codana_arena") {
            return evaluateCodanaArena(challenge, this.codanaFallacyChoice, this.codanaRefutationChoice);
        }
        return evaluateLakkhanaUpama(challenge, this.singleChoice);
    }
    getExplanationText(challenge, lang) {
        if (this.activeMode === "codana_arena") {
            return challenge.tikaAuthority[lang];
        }
        return challenge.explanation[lang];
    }
}
//# sourceMappingURL=game-view.js.map