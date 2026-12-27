import { recordGameAttempt, recordGameSessionSummary } from "./game-engine.js?v=55c05526";
import { AvataraGameView } from "./game-view.js?v=55c05526";
import { getAvataraStrings } from "./i18n.js?v=55c05526";
import { buildAvataraAnkiDeck, loadAvataraAnkiState, mergeAvataraAnkiStates, parseAvataraAnkiBackup, parseVerseHints, saveAvataraAnkiState, } from "./anki-engine.js?v=55c05526";
import { AvataraAnkiView } from "./anki-view.js?v=55c05526";
import { parseSynonyms } from "./synonyms.js?v=55c05526";
import { avataraDatasetLoader } from "./loader.js?v=55c05526";
import { applyImportedProgress, AvataraProgressStore, createEmptyAvataraProgress, parseAvataraBackupJson, serializeAvataraBackupJson, } from "./storage.js?v=55c05526";
import { applyCardReview, toggleUnitRead, upsertExegeticalNote } from "./study-engine.js?v=55c05526";
import { AvataraStudyView } from "./study-view.js?v=55c05526";
import { AvataraSynthesisView } from "./synthesis-view.js?v=55c05526";
import { createEmptyVerseQuest, parseVerseBank } from "./verse-quest-engine.js?v=55c05526";
import { AvataraVerseQuestView } from "./verse-quest-view.js?v=55c05526";
import { parseSkeleton, parseWordGloss } from "./skeleton-engine.js?v=55c05526";
function esc(s) {
    return s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}
export class AbhidhammavataraUI {
    container;
    loader;
    store;
    studyView = new AvataraStudyView();
    gameView = new AvataraGameView();
    synthesisView = new AvataraSynthesisView();
    verseQuestView = new AvataraVerseQuestView();
    ankiView = new AvataraAnkiView();
    ankiState = loadAvataraAnkiState();
    ankiDeck = null;
    verseBank = null;
    verseBankState = "idle";
    verseHints = null;
    synonyms = null;
    synonymsRequested = false;
    verseHintsRequested = false;
    studyAids = { words: null, skeleton: null };
    studyAidsRequested = false;
    onRouteTabChange;
    lang;
    activeTab = "study";
    dataset = null;
    loading = false;
    loadFailed = false;
    progress = createEmptyAvataraProgress();
    statusToast = null;
    importStrategy = "merge";
    unsubSync = null;
    constructor(container, lang, options = {}) {
        this.container = container;
        this.lang = lang;
        this.loader = options.loader ?? avataraDatasetLoader;
        this.store = options.store ?? new AvataraProgressStore();
        this.onRouteTabChange = options.onRouteTabChange;
    }
    init() {
        this.unsubSync = this.store.subscribeExternal(() => {
            if (this.dataset) {
                void this.hydrateProgress();
            }
        });
        void this.loadAll();
    }
    destroy() {
        this.unsubSync?.();
    }
    setLang(lang) {
        this.lang = lang;
        this.render();
    }
    setTab(tab, notifyRoute = false) {
        this.activeTab = tab;
        if ((tab === "quest" || tab === "anki") && this.verseBankState === "failed")
            this.verseBankState = "idle";
        if (notifyRoute) {
            this.onRouteTabChange?.(tab);
        }
        this.render();
    }
    async hydrateProgress() {
        this.progress = await this.store.load();
        this.render();
    }
    async loadAll() {
        this.loading = true;
        this.loadFailed = false;
        this.render();
        const [datasetRes, loadedProgress] = await Promise.all([
            this.loader.load(),
            this.store.load(),
        ]);
        this.loading = false;
        this.progress = loadedProgress;
        if (!datasetRes.ok) {
            this.loadFailed = true;
            this.dataset = null;
            this.render();
            return;
        }
        this.dataset = datasetRes.dataset;
        this.render();
    }
    persist(next) {
        this.progress = next;
        void this.store.save(next);
        this.render();
    }
    persistAnki(next) {
        this.ankiState = next;
        saveAvataraAnkiState(next);
        this.render();
    }
    persistQuiet(next) {
        this.progress = next;
        void this.store.save(next);
    }
    ensureVerseBank() {
        if (this.verseBank || this.verseBankState !== "idle")
            return;
        this.verseBankState = "loading";
        void fetch("./data/srs/abhidhammavatara_verses.json")
            .then((r) => (r.ok ? r.json() : Promise.reject(new Error("http"))))
            .then((raw) => {
            const bank = parseVerseBank(raw);
            if (!bank)
                throw new Error("schema");
            this.verseBank = bank;
            this.verseBankState = "idle";
        })
            .catch(() => {
            this.verseBankState = "failed";
        })
            .finally(() => {
            if (this.activeTab === "quest" || this.activeTab === "anki")
                this.render();
        });
    }
    ensureStudyAids() {
        if (this.studyAidsRequested)
            return;
        this.studyAidsRequested = true;
        const get = (url) => fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error("http"))));
        void Promise.allSettled([
            get("./data/srs/abhidhammavatara_words.json"),
            get("./data/srs/abhidhammavatara_skeleton.json"),
        ]).then(([words, skeleton]) => {
            this.studyAids = {
                words: words.status === "fulfilled" ? parseWordGloss(words.value) : null,
                skeleton: skeleton.status === "fulfilled" ? parseSkeleton(skeleton.value) : null,
            };
            this.verseQuestView.setAids(this.studyAids);
            if (this.activeTab === "anki")
                this.render();
        });
    }
    ensureVerseSynonyms() {
        if (this.synonymsRequested)
            return;
        this.synonymsRequested = true;
        void fetch("./data/srs/abhidhammavatara_synonyms.json")
            .then((r) => (r.ok ? r.json() : Promise.reject(new Error("http"))))
            .then((raw) => {
            this.synonyms = parseSynonyms(raw);
        })
            .catch(() => {
            this.synonyms = null;
        })
            .finally(() => {
            if (this.activeTab === "anki")
                this.render();
        });
    }
    ensureVerseHints() {
        if (this.verseHintsRequested)
            return;
        this.verseHintsRequested = true;
        void fetch("./data/srs/abhidhammavatara_hints.json")
            .then((r) => (r.ok ? r.json() : Promise.reject(new Error("http"))))
            .then((raw) => {
            this.verseHints = parseVerseHints(raw);
        })
            .catch(() => {
            this.verseHints = null;
        })
            .finally(() => {
            if (this.activeTab === "anki")
                this.render();
        });
    }
    render() {
        const s = getAvataraStrings(this.lang);
        if (this.loading && !this.dataset) {
            this.container.innerHTML = `
        <div class="av-workspace">
          <div class="av-empty-card"><p>${esc(s.loadingDataset)}</p></div>
        </div>
      `;
            return;
        }
        if (this.loadFailed || !this.dataset) {
            this.container.innerHTML = `
        <div class="av-workspace">
          <div class="av-empty-card">
            <p>${esc(s.loadDatasetError)}</p>
            <div>
              <button type="button" class="av-btn av-btn-primary" data-action="retry-load">${esc(s.retryBtn)}</button>
            </div>
          </div>
        </div>
      `;
            this.container.querySelector('[data-action="retry-load"]')?.addEventListener("click", () => {
                this.loader.reset();
                void this.loadAll();
            });
            return;
        }
        this.renderWorkspace(this.dataset);
    }
    renderWorkspace(dataset) {
        const s = getAvataraStrings(this.lang);
        const toastHtml = this.statusToast
            ? `<div class="av-toast ${this.statusToast.kind === "ok" ? "is-ok" : "is-err"}" role="status">${esc(this.statusToast.text)}</div>`
            : "";
        this.container.innerHTML = `
      <div class="av-workspace${this.activeTab === "synthesis" ? " is-wide" : ""}">
        <header class="av-header">
          <div class="av-header-title">
            <h1>${esc(s.moduleTitle)}</h1>
            <p>${esc(s.moduleSubtitle)}</p>
          </div>
          <div class="av-header-controls">
            <button type="button" class="av-btn av-btn-ghost" data-action="export-json">⬇ ${esc(s.backupBtn)}</button>
            <div class="av-import-group">
              <select class="av-select av-select-sm" data-import-strategy aria-label="${esc(s.importBtn)}">
                <option value="merge"${this.importStrategy === "merge" ? " selected" : ""}>${esc(s.importMerge)}</option>
                <option value="replace"${this.importStrategy === "replace" ? " selected" : ""}>${esc(s.importReplace)}</option>
              </select>
              <button type="button" class="av-btn av-btn-ghost" data-action="trigger-import">⬆ ${esc(s.importBtn)}</button>
              <input type="file" accept="application/json,.json" data-import-file hidden />
            </div>
          </div>
        </header>

        <nav class="av-mode-tabs" role="tablist" aria-label="${esc(s.moduleTitle)}">
          <button type="button" role="tab" class="av-tab-btn${this.activeTab === "study" ? " active" : ""}" aria-selected="${this.activeTab === "study" ? "true" : "false"}" data-av-tab="study">
            📖 ${esc(s.tabStudy)}
          </button>
          <button type="button" role="tab" class="av-tab-btn${this.activeTab === "game" ? " active" : ""}" aria-selected="${this.activeTab === "game" ? "true" : "false"}" data-av-tab="game">
            🎮 ${esc(s.tabGame)}
          </button>
          <button type="button" role="tab" class="av-tab-btn${this.activeTab === "quest" ? " active" : ""}" aria-selected="${this.activeTab === "quest" ? "true" : "false"}" data-av-tab="quest">
            🏆 ${esc(s.tabQuest)}
          </button>
          <button type="button" role="tab" class="av-tab-btn${this.activeTab === "synthesis" ? " active" : ""}" aria-selected="${this.activeTab === "synthesis" ? "true" : "false"}" data-av-tab="synthesis">
            🧩 ${esc(s.tabSynthesis)}
          </button>
          <button type="button" role="tab" class="av-tab-btn${this.activeTab === "anki" ? " active" : ""}" aria-selected="${this.activeTab === "anki" ? "true" : "false"}" data-av-tab="anki">
            🃏 ${esc(s.tabAnki)}
          </button>
        </nav>

        ${toastHtml}

        <div class="av-body-mount" data-av-body></div>
      </div>
    `;
        this.container.querySelectorAll("[data-av-tab]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const raw = btn.dataset.avTab;
                const nextTab = raw === "game" ? "game" : raw === "synthesis" ? "synthesis" : raw === "quest" ? "quest" : raw === "anki" ? "anki" : "study";
                this.statusToast = null;
                this.setTab(nextTab, true);
            });
        });
        this.container.querySelector('[data-action="export-json"]')?.addEventListener("click", () => {
            this.handleExportJson();
        });
        this.container.querySelector("[data-import-strategy]")?.addEventListener("change", (e) => {
            this.importStrategy = e.target.value === "replace" ? "replace" : "merge";
        });
        const fileInput = this.container.querySelector("[data-import-file]");
        this.container.querySelector('[data-action="trigger-import"]')?.addEventListener("click", () => {
            fileInput?.click();
        });
        fileInput?.addEventListener("change", () => {
            const file = fileInput.files?.[0];
            if (!file)
                return;
            void file.text().then((text) => this.handleImportJsonText(text));
        });
        const bodyMount = this.container.querySelector("[data-av-body]");
        if (this.activeTab === "study") {
            this.studyView.render(bodyMount, dataset, this.progress, this.lang, {
                onToggleUnitRead: (unitId) => this.persist(toggleUnitRead(this.progress, unitId)),
                onSaveNote: (unitId, text) => this.persist(upsertExegeticalNote(this.progress, unitId, text)),
                onRateCard: (cardId, rating) => this.persist(applyCardReview(this.progress, cardId, rating)),
                onJumpToGameChapter: (chapter) => {
                    this.gameView.setChapterFilter(chapter);
                    this.setTab("game", true);
                },
            });
        }
        else if (this.activeTab === "game") {
            this.gameView.render(bodyMount, dataset, this.progress, this.lang, {
                onRecordAttempt: (params) => {
                    const res = recordGameAttempt(this.progress, params);
                    this.progress = res.progress;
                    void this.store.save(res.progress);
                    return { awardedScore: res.awardedScore, newStreak: res.newStreak };
                },
                onRecordSession: (session) => {
                    const next = recordGameSessionSummary(this.progress, session);
                    this.progress = next;
                    void this.store.save(next);
                },
                getProgress: () => this.progress,
            });
        }
        else if (this.activeTab === "quest") {
            this.ensureVerseBank();
            this.ensureStudyAids();
            const labels = {};
            for (const ch of dataset.chapters)
                labels[ch.chapter] = `${ch.chapter}. ${ch.paliSubhead}`;
            this.verseQuestView.render(bodyMount, this.progress.verseQuest ?? createEmptyVerseQuest(), this.lang, { onUpdate: (next) => this.persistQuiet({ ...this.progress, verseQuest: next }) }, { bank: this.verseBank, loadFailed: this.verseBankState === "failed", chapterLabels: labels, aids: this.studyAids });
        }
        else if (this.activeTab === "anki") {
            this.ensureVerseBank();
            this.ensureVerseHints();
            this.ensureVerseSynonyms();
            this.ensureStudyAids();
            if (this.verseBank && !this.ankiDeck)
                this.ankiDeck = buildAvataraAnkiDeck(this.verseBank);
            const chapterInfo = new Map();
            for (const ch of dataset.chapters) {
                chapterInfo.set(ch.chapter, { pali: ch.paliSubhead, title: ch.title[this.lang] });
            }
            this.ankiView.render(bodyMount, {
                deck: this.ankiDeck,
                state: this.ankiState,
                lang: this.lang,
                chapterInfo,
                hints: this.verseHints ?? undefined,
                synonyms: this.synonyms?.get(this.lang),
                aids: this.studyAids,
                loadFailed: this.verseBankState === "failed",
            }, { onUpdate: (next) => this.persistAnki(next) });
        }
        else {
            const synthState = this.progress.synthesis;
            this.synthesisView.render(bodyMount, synthState, this.lang, {
                onUpdateSynthesis: (nextSynth) => {
                    this.persist({ ...this.progress, synthesis: nextSynth });
                },
            });
        }
    }
    exportBackupString() {
        return serializeAvataraBackupJson(this.progress, this.ankiState);
    }
    async handleImportJsonText(jsonText) {
        const s = getAvataraStrings(this.lang);
        try {
            const incoming = parseAvataraBackupJson(jsonText);
            const anki = parseAvataraAnkiBackup(jsonText);
            const next = applyImportedProgress(this.progress, incoming, this.importStrategy);
            this.progress = await this.store.save(next);
            if (anki) {
                this.ankiState = this.importStrategy === "replace" ? anki : mergeAvataraAnkiStates(this.ankiState, anki);
                saveAvataraAnkiState(this.ankiState);
            }
            this.statusToast = { kind: "ok", text: s.backupImported };
            this.render();
            return true;
        }
        catch {
            this.statusToast = { kind: "err", text: s.backupInvalid };
            this.render();
            return false;
        }
    }
    handleExportJson() {
        const s = getAvataraStrings(this.lang);
        const json = this.exportBackupString();
        try {
            const blob = new Blob([json], { type: "application/json;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            const stamp = new Date().toISOString().slice(0, 10);
            a.href = url;
            a.download = `abhidhammavatara-progress-${stamp}.json`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            this.statusToast = { kind: "ok", text: s.backupExported };
            this.render();
        }
        catch {
            this.statusToast = { kind: "err", text: s.backupFailed };
            this.render();
        }
    }
}
//# sourceMappingURL=ui.js.map