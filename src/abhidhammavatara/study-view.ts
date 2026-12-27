import { getAvataraStrings } from "./i18n.js";
import {
  computeChapterStudySummary,
  computeGlobalStudySummary,
  getDueAvataraCards,
} from "./study-engine.js";
import type {
  AvataraDataset,
  AvataraLang,
  AvataraProgressSnapshot,
  AvataraRating,
  AvataraSrsCard,
  ExegeticalUnit,
  MacroActId,
  StudyDimension,
} from "./types.js";

export interface StudyViewCallbacks {
  readonly onToggleUnitRead: (unitId: string) => void;
  readonly onSaveNote: (unitId: string, text: string) => void;
  readonly onRateCard: (cardId: string, rating: AvataraRating) => void;
  readonly onJumpToGameChapter: (chapter: number) => void;
}

type StudyScreen = "map" | "chapter" | "srs";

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

export class AvataraStudyView {
  private screen: StudyScreen = "map";
  private actFilter: MacroActId | "all" = "all";
  private dimensionFilter: StudyDimension | "all" = "all";
  private activeChapter: number = 1;
  private srsChapterFilter: number | null = null;
  private srsQueue: AvataraSrsCard[] = [];
  private srsIndex: number = 0;
  private srsRevealed: boolean = false;
  private savedNoteUnitId: string | null = null;
  /** Note text typed but not saved yet, by unit: any redraw of the page would otherwise erase it. */
  private readonly noteDrafts = new Map<string, string>();

  public resetToMap(): void {
    this.screen = "map";
    this.srsChapterFilter = null;
    this.srsQueue = [];
    this.srsIndex = 0;
    this.srsRevealed = false;
  }

  public startSrsSession(
    dataset: AvataraDataset,
    progress: AvataraProgressSnapshot,
    chapterFilter: number | null
  ): void {
    this.srsChapterFilter = chapterFilter;
    this.srsQueue = getDueAvataraCards(dataset, progress, {
      act: chapterFilter == null && this.actFilter !== "all" ? this.actFilter : null,
      chapter: chapterFilter,
      dimension: this.dimensionFilter === "all" ? null : this.dimensionFilter,
    });
    this.srsIndex = 0;
    this.srsRevealed = false;
    this.screen = "srs";
  }

  public render(
    container: HTMLElement,
    dataset: AvataraDataset,
    progress: AvataraProgressSnapshot,
    lang: AvataraLang,
    callbacks: StudyViewCallbacks
  ): void {
    if (this.screen === "chapter") {
      this.renderChapterView(container, dataset, progress, lang, callbacks);
    } else if (this.screen === "srs") {
      this.renderSrsView(container, dataset, progress, lang, callbacks);
    } else {
      this.renderMapView(container, dataset, progress, lang, callbacks);
    }
  }

  private renderMapView(
    container: HTMLElement,
    dataset: AvataraDataset,
    progress: AvataraProgressSnapshot,
    lang: AvataraLang,
    callbacks: StudyViewCallbacks
  ): void {
    const s = getAvataraStrings(lang);
    const global = computeGlobalStudySummary(dataset, progress);
    // The buttons show how many cards the session will really have, so they follow the same filters.
    const dimension = this.dimensionFilter === "all" ? null : this.dimensionFilter;
    const act = this.actFilter === "all" ? null : this.actFilter;
    const filteredDue = getDueAvataraCards(dataset, progress, { act, dimension }).length;

    const visibleActs =
      this.actFilter === "all"
        ? dataset.acts
        : dataset.acts.filter((a) => a.id === this.actFilter);

    const actOptions = [
      `<option value="all"${this.actFilter === "all" ? " selected" : ""}>${esc(s.studyAllActs)}</option>`,
      ...dataset.acts.map(
        (act) =>
          `<option value="${act.id}"${this.actFilter === act.id ? " selected" : ""}>${esc(act.title[lang])}</option>`
      ),
    ].join("");

    const dims: StudyDimension[] = ["mula_gatha", "tetrad_simile", "numerical_method", "tika_bridge"];
    const dimOptions = [
      `<option value="all"${this.dimensionFilter === "all" ? " selected" : ""}>${esc(s.studyAllDimensions)}</option>`,
      ...dims.map(
        (d) =>
          `<option value="${d}"${this.dimensionFilter === d ? " selected" : ""}>${esc(s.studyDimensionLabels[d])}</option>`
      ),
    ].join("");

    const actsHtml = visibleActs
      .map((act) => {
        const chapters = dataset.chapters.filter((c) => c.act === act.id);
        const cardsHtml = chapters
          .map((ch) => {
            const sum = computeChapterStudySummary(dataset, progress, ch.chapter);
            const srsDue = getDueAvataraCards(dataset, progress, { chapter: ch.chapter, dimension }).length;
            return `
              <article class="av-chapter-card" data-chapter="${ch.chapter}">
                <div class="av-chapter-head">
                  <span class="av-chapter-num">Pariccheda ${ch.chapter}</span>
                  <span class="av-chapter-verses">${esc(ch.verseRange)}</span>
                </div>
                <h4 class="av-chapter-pali">${esc(ch.paliSubhead)}</h4>
                <div class="av-chapter-title">${esc(ch.title[lang])}</div>
                <p class="av-chapter-focus">${esc(ch.focus[lang])}</p>
                <div class="av-progress-bar" role="progressbar" aria-label="${esc(s.studyChapterProgress)} ${ch.chapter}" aria-valuenow="${sum.progressPct}" aria-valuemin="0" aria-valuemax="100">
                  <div class="av-progress-fill" style="width:${sum.progressPct}%"></div>
                </div>
                <div class="av-chapter-metrics">
                  <span>📖 ${sum.readUnits}/${sum.totalUnits}</span>
                  <span>🧠 ${sum.masteredCards}/${sum.totalCards}</span>
                  <span>⏳ ${sum.dueCards}</span>
                  ${sum.noteCount > 0 ? `<span>📝 ${sum.noteCount}</span>` : ""}
                </div>
                <div class="av-chapter-actions">
                  <button type="button" class="av-btn av-btn-primary" data-action="open-chapter" data-chapter="${ch.chapter}">${esc(s.studyOpenChapter)}</button>
                  <button type="button" class="av-btn av-btn-ghost" data-action="chapter-srs" data-chapter="${ch.chapter}">SRS (${srsDue})</button>
                  <button type="button" class="av-btn av-btn-ghost" data-action="chapter-game" data-chapter="${ch.chapter}">🎮</button>
                </div>
              </article>
            `;
          })
          .join("");

        return `
          <section class="av-act-section">
            <header class="av-act-header">
              <div>
                <div class="av-act-pali">${esc(act.paliTitle)}</div>
                <h3 class="av-act-title">${esc(act.title[lang])}</h3>
                <p class="av-act-desc">${esc(act.description[lang])}</p>
              </div>
            </header>
            <div class="av-chapter-grid">${cardsHtml}</div>
          </section>
        `;
      })
      .join("");

    container.innerHTML = `
      <div class="av-study-shell">
        <div class="av-kpi-strip">
          <div class="av-kpi-card"><span class="av-kpi-label">${esc(s.studyUnitsRead)}</span><strong class="av-kpi-val">${global.readUnits}/${global.totalUnits}</strong></div>
          <div class="av-kpi-card"><span class="av-kpi-label">${esc(s.studySrsMastered)}</span><strong class="av-kpi-val">${global.masteredCards}/${global.totalCards}</strong></div>
          <div class="av-kpi-card"><span class="av-kpi-label">${esc(s.studyDueCards)}</span><strong class="av-kpi-val">${global.dueCards}</strong></div>
          <div class="av-kpi-card"><span class="av-kpi-label">${esc(s.studyStreak)}</span><strong class="av-kpi-val">🔥 ${global.streakDays}d</strong></div>
        </div>

        <div class="av-toolbar">
          <div class="av-toolbar-filters">
            <select class="av-select" data-filter="act" aria-label="${esc(s.studyAllActs)}">${actOptions}</select>
            <select class="av-select" data-filter="dimension" aria-label="${esc(s.studyAllDimensions)}">${dimOptions}</select>
          </div>
          <button type="button" class="av-btn av-btn-accent" data-action="start-global-srs">
            🧠 ${esc(s.studyStartSrs)} (${filteredDue})
          </button>
        </div>

        <div class="av-section-heading">
          <h2>${esc(s.studyOverviewTitle)}</h2>
          <span class="av-badge">${esc(s.studyChaptersCount)}</span>
        </div>

        ${actsHtml}
      </div>
    `;

    container.querySelector<HTMLSelectElement>('select[data-filter="act"]')?.addEventListener("change", (e) => {
      this.actFilter = (e.target as HTMLSelectElement).value as MacroActId | "all";
      this.render(container, dataset, progress, lang, callbacks);
    });

    container.querySelector<HTMLSelectElement>('select[data-filter="dimension"]')?.addEventListener("change", (e) => {
      this.dimensionFilter = (e.target as HTMLSelectElement).value as StudyDimension | "all";
      this.render(container, dataset, progress, lang, callbacks);
    });

    container.querySelector('[data-action="start-global-srs"]')?.addEventListener("click", () => {
      this.startSrsSession(dataset, progress, null);
      this.render(container, dataset, progress, lang, callbacks);
    });

    container.querySelectorAll<HTMLButtonElement>('[data-action="open-chapter"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        this.activeChapter = Number(btn.dataset.chapter);
        this.screen = "chapter";
        this.render(container, dataset, progress, lang, callbacks);
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-action="chapter-srs"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        const ch = Number(btn.dataset.chapter);
        this.startSrsSession(dataset, progress, ch);
        this.render(container, dataset, progress, lang, callbacks);
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-action="chapter-game"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        const ch = Number(btn.dataset.chapter);
        callbacks.onJumpToGameChapter(ch);
      });
    });
  }

  private renderChapterView(
    container: HTMLElement,
    dataset: AvataraDataset,
    progress: AvataraProgressSnapshot,
    lang: AvataraLang,
    callbacks: StudyViewCallbacks
  ): void {
    const s = getAvataraStrings(lang);
    const chapterMeta = dataset.chapters.find((c) => c.chapter === this.activeChapter) ?? dataset.chapters[0];
    if (!chapterMeta) {
      this.resetToMap();
      return;
    }

    const units = dataset.units
      .filter((u) => u.chapter === chapterMeta.chapter)
      .sort((a, b) => a.order - b.order);
    const readSet = new Set(progress.readUnitIds);

    const renderUnit = (u: ExegeticalUnit): string => {
      const isRead = readSet.has(u.id);
      const noteText = this.noteDrafts.get(u.id) ?? progress.notes[u.id]?.text ?? "";
      const noteSavedBadge = this.savedNoteUnitId === u.id ? `<span class="av-saved-pill">${esc(s.studyNoteSaved)}</span>` : "";

      const puranaBlock = u.puranaExcerpt
        ? `
          <div class="av-layer-box av-layer-purana">
            <div class="av-layer-head">
              <span class="av-layer-tag">${esc(s.studyLayerPurana)}</span>
              <span class="av-seg-ref">§${u.puranaExcerpt.segId}</span>
            </div>
            <div class="av-pali-quote">${nl2brEsc(u.puranaExcerpt.pali)}</div>
            <p class="av-transl-text">${nl2brEsc(u.puranaExcerpt.text[lang])}</p>
          </div>
        `
        : "";

      const abhinavaBlock = u.abhinavaExcerpt
        ? `
          <div class="av-layer-box av-layer-abhinava">
            <div class="av-layer-head">
              <span class="av-layer-tag">${esc(s.studyLayerAbhinava)}</span>
              <span class="av-seg-ref">§${u.abhinavaExcerpt.segId}</span>
            </div>
            <div class="av-pali-quote">${nl2brEsc(u.abhinavaExcerpt.pali)}</div>
            <p class="av-transl-text">${nl2brEsc(u.abhinavaExcerpt.text[lang])}</p>
          </div>
        `
        : "";

      return `
        <article class="av-unit-card${isRead ? " is-read" : ""}" data-unit-id="${u.id}">
          <header class="av-unit-header">
            <div>
              <div class="av-unit-pali">${esc(u.paliHeading)}</div>
              <h3>${esc(u.title[lang])}</h3>
              <p class="av-unit-summary">${esc(u.summary[lang])}</p>
            </div>
            <button type="button" class="av-btn ${isRead ? "av-btn-success" : "av-btn-ghost"}" data-action="toggle-read" data-unit-id="${u.id}">
              ${esc(isRead ? s.studyMarkedRead : s.studyMarkRead)}
            </button>
          </header>

          <div class="av-layers-grid">
            <div class="av-layer-box av-layer-mula">
              <div class="av-layer-head">
                <span class="av-layer-tag">${esc(s.studyLayerMula)}</span>
                <span class="av-seg-ref">§${u.mulaExcerpt.segId}</span>
              </div>
              <div class="av-pali-quote">${nl2brEsc(u.mulaExcerpt.pali)}</div>
              <p class="av-transl-text">${nl2brEsc(u.mulaExcerpt.text[lang])}</p>
            </div>
            ${puranaBlock}
            ${abhinavaBlock}
          </div>

          <div class="av-bridge-box">
            <strong>${esc(s.studyBridgeLabel)}:</strong> ${esc(u.exegeticalBridge[lang])}
          </div>

          <div class="av-note-editor">
            <textarea class="av-textarea" rows="2" data-note-input="${u.id}" aria-label="${esc(`${s.studyNoteLabel}: ${u.title[lang]}`)}" placeholder="${esc(s.studyNotePlaceholder)}">${esc(noteText)}</textarea>
            <div class="av-note-actions">
              <button type="button" class="av-btn av-btn-ghost" data-action="save-note" data-unit-id="${u.id}">${esc(s.studySaveNote)}</button>
              ${noteSavedBadge}
            </div>
          </div>
        </article>
      `;
    };

    const featuresHtml = chapterMeta.keyFeatures
      .map((f) => `<span class="av-feature-pill">✦ ${esc(f[lang])}</span>`)
      .join("");

    container.innerHTML = `
      <div class="av-study-shell">
        <div class="av-subnav">
          <button type="button" class="av-btn av-btn-ghost" data-action="back-map">${esc(s.studyBackToMap)}</button>
          <div class="av-subnav-actions">
            <button type="button" class="av-btn av-btn-primary" data-action="start-chapter-srs">🧠 ${esc(s.studyChapterSrsBtn)}</button>
            <button type="button" class="av-btn av-btn-accent" data-action="jump-chapter-game">🎮 ${esc(s.studyChapterGameBtn)}</button>
          </div>
        </div>

        <header class="av-chapter-banner">
          <div class="av-chapter-banner-meta">Pariccheda ${chapterMeta.chapter} · ${esc(chapterMeta.verseRange)} · ${esc(chapterMeta.paliTitle)}</div>
          <h2>${esc(chapterMeta.paliSubhead)} — ${esc(chapterMeta.title[lang])}</h2>
          <p>${esc(chapterMeta.focus[lang])}</p>
          <div class="av-feature-row">${featuresHtml}</div>
        </header>

        <div class="av-units-list">
          ${units.map(renderUnit).join("")}
        </div>
      </div>
    `;

    container.querySelector('[data-action="back-map"]')?.addEventListener("click", () => {
      this.savedNoteUnitId = null;
      this.screen = "map";
      this.render(container, dataset, progress, lang, callbacks);
    });

    container.querySelector('[data-action="start-chapter-srs"]')?.addEventListener("click", () => {
      this.startSrsSession(dataset, progress, chapterMeta.chapter);
      this.render(container, dataset, progress, lang, callbacks);
    });

    container.querySelector('[data-action="jump-chapter-game"]')?.addEventListener("click", () => {
      callbacks.onJumpToGameChapter(chapterMeta.chapter);
    });

    container.querySelectorAll<HTMLButtonElement>('[data-action="toggle-read"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        callbacks.onToggleUnitRead(btn.dataset.unitId!); // every toggle button carries its unit id
      });
    });

    container.querySelectorAll<HTMLTextAreaElement>("textarea[data-note-input]").forEach((input) => {
      input.addEventListener("input", () => {
        this.noteDrafts.set(input.dataset.noteInput!, input.value);
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-action="save-note"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        const uid = btn.dataset.unitId!; // every save button carries its unit id
        const input = container.querySelector<HTMLTextAreaElement>(`textarea[data-note-input="${uid}"]`)!;
        this.savedNoteUnitId = uid;
        this.noteDrafts.delete(uid);
        callbacks.onSaveNote(uid, input.value);
      });
    });
  }

  private renderSrsView(
    container: HTMLElement,
    dataset: AvataraDataset,
    progress: AvataraProgressSnapshot,
    lang: AvataraLang,
    callbacks: StudyViewCallbacks
  ): void {
    const s = getAvataraStrings(lang);
    const card = this.srsQueue[this.srsIndex];

    if (!card) {
      container.innerHTML = `
        <div class="av-study-shell">
          <div class="av-subnav">
            <button type="button" class="av-btn av-btn-ghost" data-action="back-map">${esc(s.studyBackToMap)}</button>
          </div>
          <div class="av-empty-card">
            <div class="av-empty-icon">✅</div>
            <p>${esc(s.studyNoDueCards)}</p>
          </div>
        </div>
      `;
      container.querySelector('[data-action="back-map"]')?.addEventListener("click", () => {
        this.resetToMap();
        this.render(container, dataset, progress, lang, callbacks);
      });
      return;
    }

    const answerHtml = this.srsRevealed
      ? `
        <div class="av-srs-back">
          <div class="av-srs-answer">${nl2brEsc(card.answer[lang])}</div>
          ${
            card.puranaGloss
              ? `<div class="av-srs-gloss av-layer-purana"><strong>${esc(s.studyLayerPurana)}:</strong> ${nl2brEsc(card.puranaGloss[lang])}</div>`
              : ""
          }
          ${
            card.abhinavaNote
              ? `<div class="av-srs-gloss av-layer-abhinava"><strong>${esc(s.studyLayerAbhinava)}:</strong> ${nl2brEsc(card.abhinavaNote[lang])}</div>`
              : ""
          }
          <div class="av-srs-refs">
            Mūla §${card.sourceSegIds.mula}
            ${card.sourceSegIds.purana ? ` · Purāṇa-ṭīkā §${card.sourceSegIds.purana}` : ""}
            ${card.sourceSegIds.abhinava ? ` · Vikāsinī §${card.sourceSegIds.abhinava}` : ""}
          </div>
          <div class="av-rating-row">
            <button type="button" class="av-btn av-rate-1" data-rate="1">${esc(s.studyRateAgain)}</button>
            <button type="button" class="av-btn av-rate-2" data-rate="2">${esc(s.studyRateHard)}</button>
            <button type="button" class="av-btn av-rate-3" data-rate="3">${esc(s.studyRateGood)}</button>
            <button type="button" class="av-btn av-rate-4" data-rate="4">${esc(s.studyRateEasy)}</button>
          </div>
        </div>
      `
      : `
        <div class="av-srs-reveal-wrap">
          <button type="button" class="av-btn av-btn-primary av-btn-lg" data-action="reveal-card">
            ${esc(s.studyRevealAnswer)}
          </button>
        </div>
      `;

    container.innerHTML = `
      <div class="av-study-shell">
        <div class="av-subnav">
          <button type="button" class="av-btn av-btn-ghost" data-action="back-map">${esc(s.studyBackToMap)}</button>
          <span class="av-badge">
            ${this.srsChapterFilter != null ? `Pariccheda ${this.srsChapterFilter} · ` : ""}
            ${this.srsIndex + 1} / ${this.srsQueue.length}
          </span>
        </div>

        <article class="av-srs-card">
          <div class="av-srs-card-meta">
            <span class="av-badge">Pariccheda ${card.chapter}</span>
            <span class="av-badge av-badge-dim">${esc(s.studyDimensionLabels[card.dimension])}</span>
            <span class="av-srs-term">${esc(card.paliTerm)}</span>
          </div>
          <div class="av-pali-quote">${nl2brEsc(card.mulaAnchor)}</div>
          <h3 class="av-srs-prompt">${esc(card.prompt[lang])}</h3>
          ${answerHtml}
        </article>
      </div>
    `;

    container.querySelector('[data-action="back-map"]')?.addEventListener("click", () => {
      this.resetToMap();
      this.render(container, dataset, progress, lang, callbacks);
    });

    container.querySelector('[data-action="reveal-card"]')?.addEventListener("click", () => {
      this.srsRevealed = true;
      this.render(container, dataset, progress, lang, callbacks);
    });

    container.querySelectorAll<HTMLButtonElement>("[data-rate]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rating = Number(btn.dataset.rate) as AvataraRating;
        this.srsIndex += 1;
        this.srsRevealed = false;
        callbacks.onRateCard(card.id, rating);
      });
    });
  }
}
