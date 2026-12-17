import { t } from "./i18n.js?v=700cdbfd";
import { settings, updateSettings, getHistory, pushHistory, getBookmarks, toggleBookmark, isBookmarked, } from "./state.js?v=700cdbfd";
import { renderTree, markActiveLeaf, markActiveDossierLeaf } from "./tree.js?v=700cdbfd";
import { loadChunk, renderSegments } from "./reader.js?v=700cdbfd";
import { makeActivatable } from "./a11y.js?v=700cdbfd";
import { findDossier, loadAndRenderDossier } from "./dossier.js?v=700cdbfd";
import { initDictionaryPanel } from "./dictionary.js?v=700cdbfd";
import { initSearchPanel } from "./search.js?v=700cdbfd";
import { initExportPanel } from "./export.js?v=700cdbfd";
import { APP_OFFLINE_CACHE_NAME, requestPersistentStorage, VAULT_CACHE_NAME, } from "./abhidhamma-srs/offline-store.js?v=700cdbfd";
import { MnemonicLabUI } from "./mnemonic-lab/ui.js?v=700cdbfd";
import { AbhidhammavataraUI } from "./abhidhammavatara/ui.js?v=700cdbfd";
import { initSelectionHandler, clearSelection } from "./selection.js?v=700cdbfd";
import { createLogger } from "./logger.js?v=700cdbfd";
const log = createLogger("app");
function el(id) {
    const found = document.getElementById(id);
    if (!found)
        throw new Error(`Elemento #${id} não encontrado no DOM.`);
    return found;
}
const state = {
    manifest: null,
    work: null,
    partKey: null,
    chunkIndex: 0,
    segments: [],
    dossierId: null,
    dossierCtrl: null,
};
function findWork(workId) {
    if (!state.manifest)
        return null;
    for (const group of Object.values(state.manifest.groups)) {
        const found = group.find((w) => w.id === workId);
        if (found)
            return found;
    }
    return null;
}
function getWorkGroup(workId) {
    if (!state.manifest)
        return null;
    return (Object.keys(state.manifest.groups).find((g) => state.manifest?.groups[g]?.some((w) => w.id === workId)) ?? null);
}
function workSupportsEs(work) {
    return Boolean(work?.languages?.includes("es"));
}
function resolveCommentaryMode(work) {
    const raw = settings.commentaryMode ?? (settings.translationLang === "es" ? "en+es" : "en+pt");
    if (!workSupportsEs(work)) {
        if (raw === "en+es")
            return "en+pt";
        if (raw === "es")
            return "pt";
    }
    return raw;
}
function commentaryModeToRenderFlags(mode) {
    switch (mode) {
        case "en":
            return { showPaliOverride: true, showTranslationOverride: false, effectiveLang: "en" };
        case "en+es":
            return { showPaliOverride: true, showTranslationOverride: true, effectiveLang: "es" };
        case "pt":
            return { showPaliOverride: false, showTranslationOverride: true, effectiveLang: "pt" };
        case "es":
            return { showPaliOverride: false, showTranslationOverride: true, effectiveLang: "es" };
        case "en+pt":
        default:
            return { showPaliOverride: true, showTranslationOverride: true, effectiveLang: "pt" };
    }
}
function stripTags(html) {
    return (html ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
}
function updateSettingsLabels() {
    const group = state.work ? getWorkGroup(state.work.id) : null;
    const isCommentary = group === "comentarios";
    const paliLabelEl = document.getElementById("label-show-pali");
    const translationLabelEl = document.getElementById("label-show-translation");
    const paliCb = document.getElementById("setting-show-pali");
    const translCb = document.getElementById("setting-show-translation");
    if (isCommentary) {
        const mode = resolveCommentaryMode(state.work);
        const flags = commentaryModeToRenderFlags(mode);
        const isEsMode = mode === "en+es" || mode === "es" || (mode === "en" && settings.uiLang === "es" && workSupportsEs(state.work));
        if (paliLabelEl)
            paliLabelEl.textContent = t("settingShowOriginal", settings.uiLang);
        if (translationLabelEl) {
            translationLabelEl.textContent = isEsMode
                ? t("settingShowES", settings.uiLang)
                : t("settingShowPT", settings.uiLang);
        }
        if (paliCb)
            paliCb.checked = flags.showPaliOverride;
        if (translCb)
            translCb.checked = flags.showTranslationOverride;
    }
    else {
        if (paliLabelEl)
            paliLabelEl.textContent = t("settingShowPali", settings.uiLang);
        if (translationLabelEl)
            translationLabelEl.textContent = t("settingShowTranslation", settings.uiLang);
        if (paliCb)
            paliCb.checked = settings.showPali;
        if (translCb)
            translCb.checked = settings.showTranslation;
    }
}
function applySettingsToUI() {
    if (settings.uiLang !== settings.translationLang) {
        settings.uiLang = settings.translationLang;
        updateSettings({ uiLang: settings.translationLang });
    }
    document.documentElement.style.setProperty("--font-scale", String(settings.fontSize / 17));
    el("setting-lang").value = settings.translationLang;
    updateSettingsLabels();
}
function updateHash() {
    const activeBtn = document.querySelector(".rail-btn.active");
    const panel = activeBtn ? (activeBtn.dataset.panel || "tipitaka") : "tipitaka";
    let base = `#/${panel}`;
    if (panel === "study-abhidhammavatara") {
        base = `#/study-abhidhammavatara`;
    }
    else if (panel !== "srs" && state.dossierId) {
        base = `#/dossier/${state.dossierId}`;
    }
    else if (panel !== "srs" && state.work && state.partKey && state.chunkIndex !== undefined) {
        base += `/${state.work.id}/${state.partKey}/${state.chunkIndex}`;
    }
    if (location.hash !== base) {
        location.hash = base;
    }
}
function renderBreadcrumb() {
    const breadcrumb = el("breadcrumb");
    breadcrumb.innerHTML = "";
    if (state.dossierId) {
        const dossier = findDossier(state.dossierId);
        if (dossier) {
            breadcrumb.textContent = `${t("groupTitle_dossiers", settings.uiLang)} › ${dossier.title}`;
        }
        return;
    }
    if (!state.work || !state.manifest) {
        return;
    }
    const groupKey = Object.keys(state.manifest.groups).find((g) => state.manifest?.groups[g]?.some((w) => w.id === state.work?.id));
    breadcrumb.textContent = `${t(`groupTitle_${groupKey}`, settings.uiLang)} › ${state.work.title}`;
}
function renderPartTabs() {
    const tabsEl = el("part-tabs");
    tabsEl.innerHTML = "";
    if (!state.work)
        return;
    const group = getWorkGroup(state.work.id);
    if (group === "comentarios") {
        const activeMode = resolveCommentaryMode(state.work);
        const hasEs = workSupportsEs(state.work);
        const modes = hasEs
            ? [
                { mode: "en", labelKey: "verEn" },
                { mode: "en+pt", labelKey: "verEnPt" },
                { mode: "en+es", labelKey: "verEnEs" },
                { mode: "pt", labelKey: "verPt" },
                { mode: "es", labelKey: "verEs" },
            ]
            : [
                { mode: "en", labelKey: "verEn" },
                { mode: "en+pt", labelKey: "verEnPt" },
                { mode: "pt", labelKey: "verPt" },
            ];
        for (const item of modes) {
            const btn = document.createElement("button");
            btn.className = "part-tab version-tab";
            btn.dataset.versionMode = item.mode;
            btn.textContent = t(item.labelKey, settings.uiLang);
            if (item.mode === activeMode)
                btn.classList.add("active");
            btn.addEventListener("click", () => {
                updateSettings({ commentaryMode: item.mode });
                renderPartTabs();
                renderChapterNav();
                rerenderContent();
            });
            tabsEl.appendChild(btn);
        }
        return;
    }
    for (const partKey of Object.keys(state.work.parts)) {
        const part = state.work.parts[partKey];
        if (!part)
            continue;
        const btn = document.createElement("button");
        btn.className = "part-tab";
        btn.textContent = t(`part_${partKey}`, settings.uiLang) || part.label;
        if (partKey === state.partKey)
            btn.classList.add("active");
        btn.addEventListener("click", () => void selectWork(state.work.id, partKey, 0));
        tabsEl.appendChild(btn);
    }
}
function renderChunkIndicator() {
    if (!state.work || !state.partKey)
        return;
    const part = state.work.parts[state.partKey];
    if (!part)
        return;
    const total = part.files.length;
    el("chunk-indicator").textContent = `${state.chunkIndex + 1} / ${total}`;
    el("prev-chunk").disabled = state.chunkIndex <= 0;
    el("next-chunk").disabled = state.chunkIndex >= total - 1;
}
function segIdToChunk(segId, part) {
    if (part.chunkStarts && part.chunkStarts.length === part.files.length) {
        let lo = 0, hi = part.chunkStarts.length - 1;
        while (lo < hi) {
            const mid = (lo + hi + 1) >> 1;
            if (part.chunkStarts[mid] <= segId)
                lo = mid;
            else
                hi = mid - 1;
        }
        return lo;
    }
    if (part.count && part.files.length > 0) {
        const size = Math.ceil(part.count / part.files.length);
        return Math.min(Math.floor((segId - 1) / size), part.files.length - 1);
    }
    return 0;
}
function closeChapterNav() {
    const nav = document.getElementById("chapter-nav");
    if (!nav)
        return;
    const list = nav.querySelector(".chapter-nav-list");
    const btn = nav.querySelector(".chapter-nav-btn");
    if (list)
        list.hidden = true;
    if (btn) {
        btn.classList.remove("open");
        btn.setAttribute("aria-expanded", "false");
    }
}
function clampChapterNavList(list) {
    list.style.left = "";
    list.style.right = "";
    list.style.transform = "";
    list.style.maxHeight = "";
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (vw <= 0)
        return;
    const rect = list.getBoundingClientRect();
    if (rect.width <= 0)
        return;
    const margin = 8;
    let dx = 0;
    if (rect.left < margin) {
        dx = margin - rect.left;
    }
    else if (rect.right > vw - margin) {
        dx = (vw - margin) - rect.right;
        if (rect.left + dx < margin) {
            dx = margin - rect.left;
        }
    }
    if (dx !== 0) {
        list.style.transform = `translateX(${Math.round(dx)}px)`;
    }
    if (vh > 0) {
        const bottomReserve = vw <= 600 ? 68 : margin;
        const availH = Math.floor(vh - rect.top - bottomReserve);
        if (availH >= 80) {
            list.style.maxHeight = `${availH}px`;
        }
    }
}
function renderChapterNav() {
    const navEl = el("chapter-nav");
    navEl.innerHTML = "";
    if (state.dossierId && state.dossierCtrl && state.dossierCtrl.passages.length > 0) {
        const passages = state.dossierCtrl.passages;
        navEl.hidden = false;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "chapter-nav-btn";
        btn.setAttribute("aria-expanded", "false");
        btn.innerHTML =
            `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="3" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="3" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="3" cy="18" r="1" fill="currentColor" stroke="none"/></svg>` +
                `<span>${passages.length}</span><span class="chap-arrow">▾</span>`;
        const list = document.createElement("ul");
        list.className = "chapter-nav-list";
        list.hidden = true;
        for (const item of passages) {
            const li = document.createElement("li");
            const numSpan = document.createElement("span");
            numSpan.className = "chap-num";
            numSpan.textContent = `${item.num}.`;
            const textSpan = document.createElement("span");
            textSpan.className = "chap-text";
            textSpan.textContent = item.title.replace(/^\d+\.\s*/, "");
            li.appendChild(numSpan);
            li.appendChild(textSpan);
            li.addEventListener("click", () => {
                closeChapterNav();
                state.dossierCtrl?.scrollToPassage(item.num);
            });
            list.appendChild(li);
        }
        btn.addEventListener("click", (e) => {
            const opening = list.hidden !== false;
            list.hidden = !opening;
            btn.classList.toggle("open", opening);
            btn.setAttribute("aria-expanded", String(opening));
            if (opening)
                clampChapterNavList(list);
            e.stopPropagation();
        });
        navEl.appendChild(btn);
        navEl.appendChild(list);
        return;
    }
    if (!state.work || !state.partKey) {
        navEl.hidden = true;
        return;
    }
    const part = state.work.parts[state.partKey];
    if (!part) {
        navEl.hidden = true;
        return;
    }
    const chapters = part.toc.filter((e) => e.rend === "chapter");
    if (chapters.length === 0) {
        navEl.hidden = true;
        return;
    }
    navEl.hidden = false;
    const btn = document.createElement("button");
    btn.className = "chapter-nav-btn";
    btn.setAttribute("aria-expanded", "false");
    btn.innerHTML =
        `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="3" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="3" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="3" cy="18" r="1" fill="currentColor" stroke="none"/></svg>` +
            `<span>${chapters.length}</span><span class="chap-arrow">▾</span>`;
    const list = document.createElement("ul");
    list.className = "chapter-nav-list";
    list.hidden = true;
    const isCommentary = getWorkGroup(state.work.id) === "comentarios";
    const commMode = isCommentary ? resolveCommentaryMode(state.work) : null;
    const segById = isCommentary && state.segments.length > 0
        ? new Map(state.segments.map((s) => [s.id, s]))
        : null;
    for (let i = 0; i < chapters.length; i++) {
        const entry = chapters[i];
        const chunkIdx = typeof entry.chunk === "number" ? entry.chunk : segIdToChunk(entry.id, part);
        const li = document.createElement("li");
        const numSpan = document.createElement("span");
        numSpan.className = "chap-num";
        numSpan.textContent = `${i + 1}.`;
        const textSpan = document.createElement("span");
        textSpan.className = "chap-text";
        let chapLabel = entry.text.replace(/^\d+\.\s*/, "");
        if (commMode) {
            const seg = segById?.get(entry.id);
            const ptClean = stripTags(seg?.pt || entry.pt).replace(/^\d+\.\s*/, "");
            const esClean = stripTags(seg?.es || entry.es).replace(/^\d+\.\s*/, "");
            if (commMode === "pt" && ptClean)
                chapLabel = ptClean;
            else if (commMode === "es" && esClean)
                chapLabel = esClean;
            else if (commMode === "en+pt" && ptClean && ptClean.toLowerCase() !== chapLabel.toLowerCase()) {
                chapLabel = `${chapLabel} · ${ptClean}`;
            }
            else if (commMode === "en+es" && esClean && esClean.toLowerCase() !== chapLabel.toLowerCase()) {
                chapLabel = `${chapLabel} · ${esClean}`;
            }
        }
        textSpan.textContent = chapLabel;
        li.appendChild(numSpan);
        li.appendChild(textSpan);
        li.addEventListener("click", () => {
            closeChapterNav();
            void selectWork(state.work.id, state.partKey, chunkIdx, entry.id);
        });
        list.appendChild(li);
    }
    btn.addEventListener("click", (e) => {
        const opening = list.hidden !== false;
        list.hidden = !opening;
        btn.classList.toggle("open", opening);
        btn.setAttribute("aria-expanded", String(opening));
        if (opening)
            clampChapterNavList(list);
        e.stopPropagation();
    });
    navEl.appendChild(btn);
    navEl.appendChild(list);
}
function handleNoteHover(evt, text) {
    const tooltip = el("note-tooltip");
    if (!evt || !text) {
        tooltip.classList.add("hidden");
        return;
    }
    tooltip.textContent = text;
    tooltip.style.visibility = "hidden";
    tooltip.classList.remove("hidden");
    const w = tooltip.offsetWidth || 240;
    const h = tooltip.offsetHeight || 40;
    const margin = 8;
    const vw = window.innerWidth || document.documentElement.clientWidth || 1024;
    const vh = window.innerHeight || document.documentElement.clientHeight || 768;
    let left = evt.clientX + 12;
    if (left + w + margin > vw) {
        left = evt.clientX - w - 12;
    }
    left = Math.max(margin, Math.min(left, vw - w - margin));
    let top = evt.clientY + 12;
    if (top + h + margin > vh) {
        top = evt.clientY - h - 12;
    }
    top = Math.max(margin, Math.min(top, vh - h - margin));
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
    tooltip.style.visibility = "";
}
let selectWorkSeq = 0;
async function selectWork(workId, partKey, chunkIndex, segId) {
    const work = findWork(workId);
    if (!work) {
        log.warn(`obra desconhecida: ${workId}`);
        return;
    }
    const part = work.parts[partKey];
    if (!part) {
        log.warn(`parte desconhecida: ${workId}/${partKey}`);
        return;
    }
    const reqSeq = ++selectWorkSeq;
    state.dossierId = null;
    state.dossierCtrl = null;
    state.work = work;
    state.partKey = partKey;
    state.chunkIndex = Math.max(0, Math.min(chunkIndex, part.files.length - 1));
    state.segments = [];
    el("toc-nav").style.display = "";
    el("content").classList.remove("dossier-content-mode");
    el("content").innerHTML = `<p class="loading">${t("loading", settings.uiLang)}</p>`;
    renderBreadcrumb();
    renderPartTabs();
    renderChapterNav();
    renderChunkIndicator();
    markActiveLeaf(el("tree"), workId, partKey);
    const fileName = part.files[state.chunkIndex];
    if (!fileName) {
        log.error(`fragmento inexistente para ${workId}/${partKey}[${state.chunkIndex}]`);
        return;
    }
    let loadedSegments;
    try {
        loadedSegments = await loadChunk(workId, partKey, fileName);
    }
    catch (err) {
        if (reqSeq !== selectWorkSeq)
            return;
        log.error("não foi possível carregar o fragmento", err);
        el("content").innerHTML = `<p class="loading">${t("noResults", settings.uiLang)}</p>`;
        return;
    }
    if (reqSeq !== selectWorkSeq)
        return;
    state.segments = loadedSegments;
    renderChapterNav();
    rerenderContent();
    if (segId != null) {
        const target = el("content").querySelector(`.seg[data-seg-id="${segId}"]`);
        if (target) {
            target.scrollIntoView({ block: "center" });
            target.classList.add("seg-flash");
            setTimeout(() => target.classList.remove("seg-flash"), 1600);
        }
    }
    pushHistory({
        workId,
        partKey,
        chunk: state.chunkIndex,
        title: `${work.title} — ${t(`part_${partKey}`, settings.uiLang)}`,
    });
    renderHistory();
    updateSettingsLabels();
    updateHash();
    if (window.innerWidth <= 860) {
        const sidePanel = document.getElementById("side-panel");
        const collapseBtn = document.getElementById("panel-collapse");
        if (sidePanel && !sidePanel.classList.contains("collapsed")) {
            sidePanel.classList.add("collapsed");
            document.documentElement.style.setProperty("--panel-w", "0px");
            if (collapseBtn)
                collapseBtn.textContent = "›";
        }
    }
}
async function selectDossier(dossierId, passageNum) {
    const entry = findDossier(dossierId);
    if (!entry) {
        log.warn(`dossiê desconhecido: ${dossierId}`);
        return;
    }
    const reqSeq = ++selectWorkSeq;
    state.work = null;
    state.partKey = null;
    state.segments = [];
    state.dossierId = entry.id;
    state.dossierCtrl = null;
    clearSelection();
    const contentEl = el("content");
    contentEl.classList.add("dossier-content-mode");
    contentEl.innerHTML = `<p class="loading">${t("loading", settings.uiLang)}</p>`;
    el("toc-nav").style.display = "none";
    renderBreadcrumb();
    renderPartTabs();
    renderChapterNav();
    markActiveDossierLeaf(el("tree"), entry.id);
    try {
        const ctrl = await loadAndRenderDossier(entry.id, contentEl, settings.uiLang, passageNum, () => reqSeq !== selectWorkSeq);
        if (reqSeq !== selectWorkSeq)
            return;
        state.dossierCtrl = ctrl;
    }
    catch (err) {
        if (reqSeq !== selectWorkSeq)
            return;
        log.error("não foi possível carregar o dossiê", err);
        contentEl.innerHTML = `<p class="loading">${t("noResults", settings.uiLang)}</p>`;
        return;
    }
    renderChapterNav();
    updateSettingsLabels();
    updateHash();
    if (window.innerWidth <= 860) {
        const sidePanel = document.getElementById("side-panel");
        const collapseBtn = document.getElementById("panel-collapse");
        if (sidePanel && !sidePanel.classList.contains("collapsed")) {
            sidePanel.classList.add("collapsed");
            document.documentElement.style.setProperty("--panel-w", "0px");
            if (collapseBtn)
                collapseBtn.textContent = "›";
        }
    }
}
function renderHistory() {
    const listEl = el("history-list");
    listEl.innerHTML = "";
    const history = getHistory();
    if (!history.length) {
        listEl.innerHTML = `<p class="side-empty">${t("emptyHistory", settings.uiLang)}</p>`;
        return;
    }
    for (const entry of history) {
        const div = document.createElement("div");
        div.className = "side-item";
        makeActivatable(div);
        div.textContent = entry.title;
        div.addEventListener("click", () => void selectWork(entry.workId, entry.partKey, entry.chunk));
        listEl.appendChild(div);
    }
}
function renderBookmarks() {
    const listEl = el("bookmark-list");
    listEl.innerHTML = "";
    const bookmarks = getBookmarks();
    if (!bookmarks.length) {
        listEl.innerHTML = `<p class="side-empty">${t("emptyBookmarks", settings.uiLang)}</p>`;
        return;
    }
    for (const entry of bookmarks) {
        const div = document.createElement("div");
        div.className = "side-item";
        makeActivatable(div);
        div.textContent = entry.snippet || `${entry.workId} / ${entry.partKey}`;
        div.addEventListener("click", () => void selectWork(entry.workId, entry.partKey, entry.chunk, entry.segId));
        listEl.appendChild(div);
    }
}
let switchPanel;
let collapseSidePanel;
function wireIconRail() {
    const buttons = document.querySelectorAll(".rail-btn");
    const panels = document.querySelectorAll(".panel");
    const sidePanel = el("side-panel");
    const collapseBtn = el("panel-collapse");
    const root = document.documentElement;
    const MIN_W = 120;
    const MAX_W = 450;
    let collapseTimer = null;
    function clearCollapseTimer() {
        if (collapseTimer !== null) {
            clearTimeout(collapseTimer);
            collapseTimer = null;
        }
    }
    function currentRenderedW() {
        return sidePanel.getBoundingClientRect().width;
    }
    function doCollapse() {
        clearCollapseTimer();
        const w = currentRenderedW();
        if (w > 0)
            localStorage.setItem("panelW", String(Math.round(w)));
        sidePanel.classList.add("collapsed");
        collapseBtn.textContent = "›";
        collapseTimer = setTimeout(() => {
            collapseTimer = null;
            if (sidePanel.classList.contains("collapsed")) {
                root.style.setProperty("--panel-w", "0px");
            }
        }, 160);
    }
    function doExpand() {
        clearCollapseTimer();
        const saved = localStorage.getItem("panelW");
        const w = saved ? Math.max(MIN_W, parseInt(saved, 10)) : 280;
        root.style.setProperty("--panel-w", w + "px");
        sidePanel.classList.remove("collapsed");
        collapseBtn.textContent = "‹";
    }
    collapseSidePanel = doCollapse;
    const savedW = localStorage.getItem("panelW");
    if (savedW) {
        const w = parseInt(savedW, 10);
        if (w >= MIN_W)
            root.style.setProperty("--panel-w", w + "px");
    }
    const FULLSCREEN_PANELS = new Set(["srs", "abhidhamma-srs", "mnemonic-srs", "study-abhidhammavatara"]);
    const COMPANION_PANELS = new Set(["dictionary"]);
    const readerHeader = el("reader-header");
    const readerContent = el("content");
    const tocNav = el("toc-nav");
    const readerSrs = el("reader-srs");
    const readerAvatara = document.getElementById("reader-avatara");
    function toggleReaderOverlay(target) {
        const isFullscreen = target && FULLSCREEN_PANELS.has(target);
        readerHeader.style.display = isFullscreen ? "none" : "";
        readerContent.style.display = isFullscreen ? "none" : "";
        tocNav.style.display = isFullscreen || state.dossierId ? "none" : "";
        const isSrsOverlay = target === "srs" || target === "abhidhamma-srs" || target === "mnemonic-srs";
        readerSrs.style.display = isSrsOverlay ? "flex" : "none";
        if (readerAvatara) {
            readerAvatara.style.display = target === "study-abhidhammavatara" ? "flex" : "none";
        }
    }
    switchPanel = (target, skipHashUpdate = false) => {
        if (!target)
            return;
        const isMobile = window.innerWidth <= 860;
        const isFullscreen = FULLSCREEN_PANELS.has(target);
        const keepAvatara = COMPANION_PANELS.has(target) && !!readerAvatara && readerAvatara.style.display === "flex";
        if (isFullscreen) {
            if (!sidePanel.classList.contains("collapsed"))
                doCollapse();
        }
        else {
            doExpand();
        }
        const railTarget = target === "abhidhamma-srs" || target === "mnemonic-srs" ? "srs" : target;
        buttons.forEach((b) => {
            const isActive = b.dataset.panel === railTarget;
            b.classList.toggle("active", isActive);
            if (isActive && isMobile) {
                b.scrollIntoView?.({ behavior: "smooth", block: "nearest", inline: "center" });
            }
        });
        const panelIdTarget = target === "abhidhamma-srs" || target === "mnemonic-srs"
            ? "panel-srs"
            : `panel-${target}`;
        panels.forEach((p) => p.classList.toggle("active", p.id === panelIdTarget));
        if (keepAvatara) {
            document.querySelector('.rail-btn[data-panel="study-abhidhammavatara"]')?.classList.add("companion-of");
            if (target === "dictionary") {
                setTimeout(() => document.getElementById("dict-search")?.focus({ preventScroll: true }), 0);
            }
            return;
        }
        document.querySelectorAll(".rail-btn.companion-of").forEach((b) => b.classList.remove("companion-of"));
        toggleReaderOverlay(target);
        if (target === "srs" || target === "mnemonic-srs" || target === "abhidhamma-srs") {
            setSrsModeGlobal?.("mnemonic", false);
        }
        else if (target === "study-abhidhammavatara") {
            ensureAvataraMounted();
        }
        if (target === "export" && state.work) {
            const exportWorkSel = document.getElementById("export-work");
            if (exportWorkSel && Array.from(exportWorkSel.options).some((o) => o.value === state.work.id)) {
                if (exportWorkSel.value !== state.work.id) {
                    exportWorkSel.value = state.work.id;
                    exportWorkSel.dispatchEvent(new Event("change"));
                }
            }
        }
        if (!skipHashUpdate)
            updateHash();
    };
    buttons.forEach((btn) => {
        btn.addEventListener("click", () => {
            const target = btn.dataset.panel;
            if (!target)
                return;
            if (btn.classList.contains("active") && !sidePanel.classList.contains("collapsed")) {
                doCollapse();
                return;
            }
            switchPanel?.(target);
        });
    });
    collapseBtn.addEventListener("click", () => {
        if (sidePanel.classList.contains("collapsed"))
            doExpand();
        else
            doCollapse();
    });
    const sideCloseBtn = document.getElementById("side-panel-close");
    sideCloseBtn?.addEventListener("click", () => {
        if (!sidePanel.classList.contains("collapsed"))
            doCollapse();
    });
    const resizer = el("panel-resizer");
    let isResizing = false;
    let resizeStartX = 0;
    let resizeStartW = 0;
    resizer.addEventListener("mousedown", (e) => {
        clearCollapseTimer();
        isResizing = true;
        resizeStartX = e.clientX;
        resizeStartW = currentRenderedW();
        document.body.style.cursor = "col-resize";
        document.body.style.userSelect = "none";
        e.preventDefault();
    });
    document.addEventListener("mousemove", (e) => {
        if (!isResizing)
            return;
        const dynamicMax = Math.min(MAX_W, window.innerWidth - 120);
        const newW = Math.max(0, Math.min(dynamicMax, resizeStartW + e.clientX - resizeStartX));
        const snap = newW < 60 ? 0 : newW;
        root.style.setProperty("--panel-w", snap + "px");
        if (snap === 0) {
            sidePanel.classList.add("collapsed");
            collapseBtn.textContent = "›";
        }
        else {
            sidePanel.classList.remove("collapsed");
            collapseBtn.textContent = "‹";
        }
    });
    document.addEventListener("mouseup", () => {
        if (!isResizing)
            return;
        isResizing = false;
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        const finalW = currentRenderedW();
        if (finalW >= MIN_W)
            localStorage.setItem("panelW", String(Math.round(finalW)));
    });
}
function rerenderContent() {
    const content = el("content");
    const savedScroll = content.scrollTop;
    clearSelection();
    if (!state.work || !state.partKey || !state.segments.length)
        return;
    const work = state.work;
    const partKey = state.partKey;
    const group = getWorkGroup(work.id);
    const isCommentary = group === "comentarios";
    const commFlags = isCommentary ? commentaryModeToRenderFlags(resolveCommentaryMode(work)) : null;
    renderSegments(state.segments, content, {
        onNoteHover: handleNoteHover,
        isCommentary,
        ...(commFlags ?? {}),
        isBookmarked: (segId) => isBookmarked(work.id, partKey, segId),
        onBookmarkToggle: (seg) => {
            const active = toggleBookmark({
                workId: work.id,
                partKey,
                segId: seg.id,
                chunk: state.chunkIndex,
                snippet: (seg.pali || seg[settings.translationLang] || "").slice(0, 80),
            });
            renderBookmarks();
            return active;
        },
    });
    applyStaticI18n();
    if (savedScroll > 0) {
        setTimeout(() => { content.scrollTop = savedScroll; }, 0);
    }
}
let deferredPrompt = window.__deferredPwaPrompt ?? null;
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    window.__deferredPwaPrompt = e;
    const installContainer = document.getElementById('pwa-install-container');
    if (installContainer)
        installContainer.style.display = 'block';
});
window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    window.__deferredPwaPrompt = null;
    const installContainer = document.getElementById('pwa-install-container');
    if (installContainer)
        installContainer.style.display = 'none';
});
async function cacheAllForOffline(btn) {
    if (!('caches' in window))
        return;
    const origHtml = btn.innerHTML;
    btn.disabled = true;
    try {
        void requestPersistentStorage();
        const cache = await caches.open(APP_OFFLINE_CACHE_NAME);
        const urls = [
            './',
            './index.html',
            './manifest.json',
            './css/style.css',
            './fonts/GentiumBookPlus-Regular.ttf',
            './fonts/GentiumBookPlus-Italic.ttf',
            './img/logo.png',
            './img/icon-192.png',
            './img/icon-512.png',
            './data/manifest.json',
            './data/search/manifest.json',
            './data/dictionary/pali_core.json',
            './data/dictionary/common_pali.json',
            './data/srs/abhidhamma_cards.json',
            './data/srs/vocabulary.json',
            './data/srs/abhidhammavatara_dataset.json',
            './data/srs/abhidhammavatara_verses.json',
            './data/dossiers/sukkhavipassaka.html',
            './js/app.js',
            './js/dictionary.js',
            './js/dossier.js',
            './js/export.js',
            './js/graph.js',
            './js/i18n.js',
            './js/logger.js',
            './js/reader.js',
            './js/search.js',
            './js/selection.js',
            './js/srs.js',
            './js/state.js',
            './js/tree.js',
            './js/types.js',
            './js/ai-feature/debate-scenarios.js',
            './js/ai-feature/ui.js',
            './js/ontology/cetasika.js',
            './js/ontology/citta.js',
            './js/ontology/commentary.js',
            './js/ontology/formal_logic.js',
            './js/ontology/kathavatthu.js',
            './js/ontology/kathavatthu_logic.js',
            './js/ontology/sampayoganaya.js',
            './js/abhidhamma-srs/types.js',
            './js/abhidhamma-srs/scheduler.js',
            './js/abhidhamma-srs/offline-store.js',
            './js/abhidhamma-srs/ui.js',
            './js/mnemonic-lab/data.js',
            './js/mnemonic-lab/nary-chapters-data.js',
            './js/mnemonic-lab/chapters/ch0-synthesis.js',
            './js/mnemonic-lab/chapters/ch2-laws.js',
            './js/mnemonic-lab/chapters/ch2-sangaha.js',
            './js/mnemonic-lab/chapters/ch3-pakinnaka.js',
            './js/mnemonic-lab/chapters/ch4-vithi.js',
            './js/mnemonic-lab/chapters/ch5-vithimutta.js',
            './js/mnemonic-lab/chapters/ch6-rupa.js',
            './js/mnemonic-lab/chapters/ch7-granular.js',
            './js/mnemonic-lab/chapters/ch7-samuccaya.js',
            './js/mnemonic-lab/chapters/ch8-paccaya.js',
            './js/mnemonic-lab/chapters/ch9-kammatthana.js',
            './js/mnemonic-lab/chapters/mula-supplements.js',
            './js/mnemonic-lab/engine.js',
            './js/mnemonic-lab/ui.js',
            './js/abhidhammavatara/types.js',
            './js/abhidhammavatara/i18n.js',
            './js/abhidhammavatara/loader.js',
            './js/abhidhammavatara/storage.js',
            './js/abhidhammavatara/study-engine.js',
            './js/abhidhammavatara/game-engine.js',
            './js/abhidhammavatara/study-view.js',
            './js/abhidhammavatara/game-view.js',
            './js/abhidhammavatara/synthesis-types.js',
            './js/abhidhammavatara/synthesis-catalog-dhammas.js',
            './js/abhidhammavatara/synthesis-catalog.js',
            './js/abhidhammavatara/synthesis-engine.js',
            './js/abhidhammavatara/synthesis-challenge.js',
            './js/abhidhammavatara/synthesis-challenge-view.js',
            './js/abhidhammavatara/verse-quest-engine.js',
            './js/abhidhammavatara/verse-quest-types.js',
            './js/abhidhammavatara/verse-quest-view.js',
            './js/abhidhammavatara/tetrad-engine.js',
            './js/abhidhammavatara/confusion-engine.js',
            './js/abhidhammavatara/synthesis-view.js',
            './js/abhidhammavatara/ui.js',
        ];
        if (state.manifest?.groups) {
            for (const group of Object.values(state.manifest.groups)) {
                for (const work of group) {
                    for (const part of Object.values(work.parts || {})) {
                        for (const file of part.files || []) {
                            urls.push(`./data/works/${work.id}/${file}`);
                        }
                    }
                }
            }
        }
        const total = urls.length;
        let done = 0;
        const BATCH = 6;
        for (let i = 0; i < total; i += BATCH) {
            const slice = urls.slice(i, i + BATCH);
            await Promise.all(slice.map(async (u) => {
                try {
                    const existing = await cache.match(u);
                    if (!existing) {
                        const r = await fetch(u);
                        if (r.ok)
                            await cache.put(u, r.clone());
                    }
                }
                catch {
                }
            }));
            done = Math.min(total, i + slice.length);
            const pct = Math.round((done / total) * 100);
            btn.innerHTML = `<span style="font-size: 16px;">⏳</span> Offline (${pct}%)`;
        }
        btn.innerHTML = `<span style="font-size: 18px;">✅</span> Offline 100%`;
        setTimeout(() => {
            btn.disabled = false;
            btn.innerHTML = origHtml;
        }, 3500);
    }
    catch {
        btn.disabled = false;
        btn.innerHTML = origHtml;
    }
}
function wireSettingsPanel() {
    const installContainer = document.getElementById('pwa-install-container');
    const isStandalone = window.matchMedia?.('(display-mode: standalone)')?.matches ||
        navigator.standalone === true;
    if (installContainer && isStandalone) {
        installContainer.style.display = 'none';
    }
    else if (installContainer && 'caches' in window && !('onbeforeinstallprompt' in window)) {
        installContainer.style.display = 'block';
    }
    const installBtn = document.getElementById('btn-install-pwa');
    if (installBtn) {
        installBtn.addEventListener('click', async () => {
            const promptEvent = deferredPrompt || window.__deferredPwaPrompt;
            if (promptEvent) {
                promptEvent.prompt();
                const { outcome } = await promptEvent.userChoice;
                deferredPrompt = null;
                window.__deferredPwaPrompt = null;
                if (outcome === 'accepted') {
                    if (installContainer)
                        installContainer.style.display = 'none';
                    return;
                }
            }
            await cacheAllForOffline(installBtn);
        });
    }
    const langSelect = el("setting-lang");
    langSelect.addEventListener("change", () => {
        const newLang = langSelect.value;
        let nextCommMode = settings.commentaryMode;
        if (newLang === "es") {
            if (!nextCommMode || nextCommMode === "en+pt")
                nextCommMode = "en+es";
            else if (nextCommMode === "pt")
                nextCommMode = "es";
        }
        else if (newLang === "pt") {
            if (nextCommMode === "en+es")
                nextCommMode = "en+pt";
            else if (nextCommMode === "es")
                nextCommMode = "pt";
        }
        updateSettings({
            translationLang: newLang,
            uiLang: newLang,
            ...(nextCommMode ? { commentaryMode: nextCommMode } : {}),
        });
        rerenderContent();
        refreshLocalizedUI();
        window.dispatchEvent(new Event("languageChanged"));
    });
    el("font-inc").addEventListener("click", () => {
        updateSettings({ fontSize: Math.min(settings.fontSize + 1, 28) });
        applySettingsToUI();
    });
    el("font-dec").addEventListener("click", () => {
        updateSettings({ fontSize: Math.max(settings.fontSize - 1, 12) });
        applySettingsToUI();
    });
    const handleCommentaryCheckboxChange = (changed) => {
        const curMode = resolveCommentaryMode(state.work);
        const hasEs = workSupportsEs(state.work);
        const targetTransl = hasEs && (curMode === "en+es" || curMode === "es" || settings.translationLang === "es") ? "es" : "pt";
        let pChecked = showPali.checked;
        let tChecked = showTranslation.checked;
        if (!pChecked && !tChecked) {
            if (changed === "pali")
                tChecked = true;
            else
                pChecked = true;
        }
        let nextMode = "en+pt";
        if (pChecked && tChecked)
            nextMode = targetTransl === "es" ? "en+es" : "en+pt";
        else if (pChecked && !tChecked)
            nextMode = "en";
        else
            nextMode = targetTransl;
        updateSettings({ commentaryMode: nextMode });
        renderPartTabs();
        renderChapterNav();
        rerenderContent();
    };
    const showPali = el("setting-show-pali");
    showPali.addEventListener("change", () => {
        if (state.work && getWorkGroup(state.work.id) === "comentarios") {
            handleCommentaryCheckboxChange("pali");
            return;
        }
        updateSettings({ showPali: showPali.checked });
        rerenderContent();
    });
    const showTranslation = el("setting-show-translation");
    showTranslation.addEventListener("change", () => {
        if (state.work && getWorkGroup(state.work.id) === "comentarios") {
            handleCommentaryCheckboxChange("transl");
            return;
        }
        updateSettings({ showTranslation: showTranslation.checked });
        rerenderContent();
    });
}
function applyStaticI18n() {
    document.documentElement.lang = settings.uiLang;
    document.querySelectorAll("[data-i18n]").forEach((node) => {
        const key = node.dataset.i18n;
        if (key) {
            const value = t(key, settings.uiLang);
            if (node.hasAttribute("data-i18n-html"))
                node.innerHTML = value;
            else
                node.textContent = value;
        }
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((node) => {
        const key = node.dataset.i18nPlaceholder;
        if (key)
            node.placeholder = t(key, settings.uiLang);
    });
    document.querySelectorAll("[data-i18n-title]").forEach((node) => {
        const key = node.dataset.i18nTitle;
        if (key)
            node.title = t(key, settings.uiLang);
    });
    document.querySelectorAll("[data-i18n-aria-label]").forEach((node) => {
        const key = node.dataset.i18nAriaLabel;
        if (key)
            node.setAttribute("aria-label", t(key, settings.uiLang));
    });
    updateSettingsLabels();
}
let mnemonicLabInstance = null;
let avataraStudyInstance = null;
function ensureAvataraMounted() {
    if (avataraStudyInstance)
        return avataraStudyInstance;
    const avataraMount = document.getElementById("reader-avatara");
    if (!avataraMount)
        return null;
    avataraStudyInstance = new AbhidhammavataraUI(avataraMount, settings.uiLang, {
        onRouteTabChange: (tab) => {
            history.replaceState(null, "", `#/study-abhidhammavatara/${tab}`);
        },
    });
    avataraStudyInstance.init();
    return avataraStudyInstance;
}
function refreshLocalizedUI() {
    applyStaticI18n();
    updateSettingsLabels();
    const welcomeTextEl = document.querySelector("#content .welcome-text");
    if (welcomeTextEl) {
        welcomeTextEl.textContent = t("welcomeBody", settings.uiLang);
    }
    const debateBtn = document.getElementById("btn-toggle-interlocutor");
    const debateBox = document.getElementById("interlocutor-container");
    if (debateBtn && debateBox) {
        debateBtn.textContent =
            debateBox.style.display === "block"
                ? t("debate_btn_close", settings.uiLang)
                : t("debate_btn_open", settings.uiLang);
    }
    if (mnemonicLabInstance) {
        mnemonicLabInstance.setLang(settings.uiLang);
    }
    if (avataraStudyInstance) {
        avataraStudyInstance.setLang(settings.uiLang);
    }
    if (state.dossierCtrl) {
        state.dossierCtrl.localize(settings.uiLang);
    }
    if (!state.manifest)
        return;
    renderTree(state.manifest, el("tree"), (workId, partKey, chunkIndex) => void selectWork(workId, partKey, chunkIndex), (dossierId) => void selectDossier(dossierId));
    if (state.work && state.partKey) {
        markActiveLeaf(el("tree"), state.work.id, state.partKey);
    }
    else if (state.dossierId) {
        markActiveDossierLeaf(el("tree"), state.dossierId);
    }
    renderBreadcrumb();
    renderPartTabs();
    renderChapterNav();
    renderHistory();
    renderBookmarks();
    const exportBody = document.getElementById("export-panel-body");
    if (exportBody) {
        exportBody.innerHTML = "";
        initExportPanel(state.manifest, exportBody, () => state.work?.id ?? null);
    }
}
function wireChunkNav() {
    el("prev-chunk").addEventListener("click", () => {
        if (state.work && state.partKey && state.chunkIndex > 0) {
            void selectWork(state.work.id, state.partKey, state.chunkIndex - 1);
        }
    });
    el("next-chunk").addEventListener("click", () => {
        if (!state.work || !state.partKey)
            return;
        const part = state.work.parts[state.partKey];
        if (part && state.chunkIndex < part.files.length - 1) {
            void selectWork(state.work.id, state.partKey, state.chunkIndex + 1);
        }
    });
}
let setSrsModeGlobal = null;
function wireSrsNavigation() {
    const menuItems = document.querySelectorAll(".srs-menu-item, .srs-tab-btn");
    const mnemonicPanel = document.getElementById("srs-mnemonic-main");
    const setMode = (_mode, updateHashRoute = true) => {
        menuItems.forEach((b) => {
            const active = b.dataset.srsMode === "mnemonic";
            b.classList.toggle("active", active);
            if (b.hasAttribute("aria-selected")) {
                b.setAttribute("aria-selected", active ? "true" : "false");
            }
        });
        if (mnemonicPanel) {
            mnemonicPanel.style.display = "flex";
            if (!mnemonicLabInstance) {
                mnemonicLabInstance = new MnemonicLabUI(mnemonicPanel, settings.uiLang);
                mnemonicLabInstance.init();
            }
        }
        if (updateHashRoute) {
            history.replaceState(null, "", "#/srs/mnemonic");
        }
    };
    setSrsModeGlobal = setMode;
    menuItems.forEach((btn) => {
        btn.addEventListener("click", () => {
            setMode("mnemonic", true);
            collapseSidePanel?.();
        });
    });
    setMode("mnemonic", false);
}
function parseHash() {
    const hash = location.hash.replace(/^#\/?/, "");
    if (!hash)
        return null;
    const parts = (hash.split("?")[0] || "").split("/").filter(Boolean);
    if (parts.length === 0)
        return null;
    let panel = "tipitaka";
    let workId, partKey, chunkIndexStr;
    let dossierId;
    let avataraTab;
    const knownPanels = new Set(["tipitaka", "dictionary", "history", "search", "settings", "export", "srs", "abhidhamma-srs", "mnemonic-srs", "study-abhidhammavatara"]);
    if (parts[0] === "dossier" && parts[1]) {
        parts.shift();
        dossierId = parts.shift();
        panel = "tipitaka";
    }
    else if (parts[0] === "study-abhidhammavatara") {
        const sub = parts[1];
        parts.shift();
        panel = "study-abhidhammavatara";
        if (sub === "game" || sub === "study" || sub === "synthesis" || sub === "quest" || sub === "anki") {
            parts.shift();
            avataraTab = sub;
        }
    }
    else if (parts[0] === "srs" && parts[1] === "abhidhamma") {
        parts.shift();
        parts.shift();
        panel = "abhidhamma-srs";
    }
    else if ((parts[0] === "srs" || parts[0] === "tools") && parts[1] === "mnemonic") {
        parts.shift();
        parts.shift();
        panel = "mnemonic-srs";
    }
    else if (parts[0] && knownPanels.has(parts[0])) {
        panel = parts.shift();
    }
    if (!dossierId && parts.length >= 3) {
        [workId, partKey, chunkIndexStr] = parts;
    }
    const route = { panel };
    if (dossierId) {
        route.dossierId = dossierId;
    }
    if (avataraTab) {
        route.avataraTab = avataraTab;
    }
    if (workId && partKey && chunkIndexStr) {
        route.workId = workId;
        route.partKey = partKey;
        const parsedChunk = Number(chunkIndexStr);
        route.chunkIndex = Number.isFinite(parsedChunk) ? parsedChunk : 0;
    }
    const queryPart = location.hash.split('?')[1];
    const urlParams = new URLSearchParams(queryPart || "");
    if (urlParams.has("seg")) {
        const s = parseInt(urlParams.get("seg"), 10);
        if (!isNaN(s))
            route.segId = s;
    }
    if (urlParams.has("p")) {
        const p = parseInt(urlParams.get("p"), 10);
        if (!isNaN(p))
            route.passageNum = p;
    }
    if (urlParams.has("q")) {
        route.q = urlParams.get("q");
    }
    return route;
}
function wireRouting() {
    window.addEventListener("hashchange", () => {
        const route = parseHash();
        if (!route)
            return;
        const activeBtn = document.querySelector(".rail-btn.active");
        if (!activeBtn ||
            activeBtn.dataset.panel !== route.panel ||
            route.panel === "srs" ||
            route.panel === "abhidhamma-srs" ||
            route.panel === "mnemonic-srs" ||
            route.panel === "study-abhidhammavatara") {
            switchPanel?.(route.panel, true);
        }
        if (route.panel === "study-abhidhammavatara" && route.avataraTab) {
            ensureAvataraMounted()?.setTab(route.avataraTab, false);
        }
        if (route.dossierId) {
            if (state.dossierId === route.dossierId) {
                if (route.passageNum != null) {
                    if (window.innerWidth <= 860)
                        collapseSidePanel?.();
                    state.dossierCtrl?.scrollToPassage(route.passageNum);
                }
            }
            else {
                void selectDossier(route.dossierId, route.passageNum);
            }
            return;
        }
        if (route.workId && route.partKey && route.chunkIndex !== undefined) {
            if (state.work?.id === route.workId && state.partKey === route.partKey && state.chunkIndex === route.chunkIndex) {
                if (route.segId != null) {
                    if (window.innerWidth <= 860) {
                        collapseSidePanel?.();
                    }
                    const target = el("content").querySelector(`.seg[data-seg-id="${route.segId}"]`);
                    if (target) {
                        target.scrollIntoView({ block: "center" });
                        target.classList.add("seg-flash");
                        setTimeout(() => target.classList.remove("seg-flash"), 1600);
                    }
                }
            }
            else {
                void selectWork(route.workId, route.partKey, route.chunkIndex, route.segId);
            }
        }
    });
}
function renderWelcome() {
    const contentEl = el("content");
    contentEl.classList.remove("dossier-content-mode");
    contentEl.innerHTML = `
    <div class="welcome">
      <img src="img/logo.png" alt="Dhammacakka" class="welcome-logo" />
      <p class="welcome-text">${t("welcomeBody", settings.uiLang)}</p>
    </div>`;
}
async function init() {
    if ('serviceWorker' in navigator) {
        if ('caches' in window) {
            caches.keys().then((keys) => {
                for (const k of keys) {
                    if (k !== APP_OFFLINE_CACHE_NAME && k !== VAULT_CACHE_NAME)
                        void caches.delete(k);
                }
            }).catch(() => { });
        }
        navigator.serviceWorker.register('service-worker.js').then((reg) => {
            void reg.update();
        }).catch((err) => {
            console.error('Service Worker registration failed: ', err);
        });
    }
    try {
        const res = await fetch("data/manifest.json");
        if (!res.ok)
            throw new Error(`HTTP ${res.status}`);
        state.manifest = (await res.json());
    }
    catch (err) {
        log.error("falha ao carregar manifest.json — o site não pode continuar", err);
        el("content").innerHTML = `<p class="loading">${t("noResults", settings.uiLang)}</p>`;
        return;
    }
    applySettingsToUI();
    applyStaticI18n();
    renderTree(state.manifest, el("tree"), (workId, partKey, chunkIndex) => void selectWork(workId, partKey, chunkIndex), (dossierId) => void selectDossier(dossierId));
    renderBreadcrumb();
    renderHistory();
    renderBookmarks();
    wireIconRail();
    wireSettingsPanel();
    wireChunkNav();
    wireRouting();
    document.addEventListener("click", closeChapterNav);
    initDictionaryPanel(el("dict-search"), el("dict-results"));
    initSearchPanel(el("search-input"), el("search-results"), (hit) => void selectWork(hit.workId, hit.partKey, hit.chunk || 0, hit.segId));
    initSelectionHandler(el("content"));
    initExportPanel(state.manifest, el("export-panel-body"), () => state.work?.id ?? null);
    const mnemonicMount = document.getElementById("srs-mnemonic-main");
    if (mnemonicMount) {
        mnemonicLabInstance = new MnemonicLabUI(mnemonicMount, settings.uiLang);
        mnemonicLabInstance.init();
    }
    wireSrsNavigation();
    const route = parseHash();
    if (route) {
        if (route.panel !== "tipitaka") {
            switchPanel?.(route.panel, true);
        }
        if (route.panel === "study-abhidhammavatara" && route.avataraTab) {
            ensureAvataraMounted()?.setTab(route.avataraTab, false);
        }
        if (route.dossierId) {
            await selectDossier(route.dossierId, route.passageNum);
        }
        else if (route.workId && route.partKey && route.chunkIndex !== undefined) {
            await selectWork(route.workId, route.partKey, route.chunkIndex, route.segId);
        }
        else {
            renderWelcome();
        }
    }
    else {
        renderWelcome();
    }
}
void init();
const toggleInterlocutorBtn = document.getElementById('btn-toggle-interlocutor');
const interlocutorContainer = document.getElementById('interlocutor-container');
if (toggleInterlocutorBtn && interlocutorContainer) {
    let isInterlocutorLoaded = false;
    toggleInterlocutorBtn.addEventListener('click', async () => {
        if (!isInterlocutorLoaded) {
            toggleInterlocutorBtn.textContent = t('debate_btn_loading', settings.uiLang);
            try {
                const { initInterlocutorPanel } = await import('./ai-feature/ui.js?v=700cdbfd');
                initInterlocutorPanel(interlocutorContainer);
                isInterlocutorLoaded = true;
                interlocutorContainer.addEventListener('interlocutor-submit', (e) => {
                    console.log('[Interlocutor Event Caught by App]:', e.detail);
                });
            }
            catch (err) {
                console.error('Failed to load Abhidhammika Interlocutor:', err);
                toggleInterlocutorBtn.textContent = t('debate_btn_error', settings.uiLang);
                return;
            }
        }
        if (interlocutorContainer.style.display === 'none') {
            interlocutorContainer.style.display = 'block';
            toggleInterlocutorBtn.textContent = t('debate_btn_close', settings.uiLang);
            toggleInterlocutorBtn.setAttribute('aria-expanded', 'true');
        }
        else {
            interlocutorContainer.style.display = 'none';
            toggleInterlocutorBtn.textContent = t('debate_btn_open', settings.uiLang);
            toggleInterlocutorBtn.setAttribute('aria-expanded', 'false');
        }
    });
}
console.log('Cache Bust: 1788398640');
//# sourceMappingURL=app.js.map