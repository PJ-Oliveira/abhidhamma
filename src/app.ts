import { t } from "./i18n.js";
import {
  settings,
  updateSettings,
  getHistory,
  pushHistory,
  getBookmarks,
  toggleBookmark,
  isBookmarked,
  MIN_FONT_SIZE,
  MAX_FONT_SIZE,
} from "./state.js";
import { CORE_ASSETS } from "./offline-assets.js";
import { expandSidePanel, PANEL_MIN_W, storedPanelWidth, storePanelWidth } from "./side-panel.js";
import { renderTree, markActiveLeaf, markActiveDossierLeaf } from "./tree.js";
import { loadChunk, renderSegments } from "./reader.js";
import { makeActivatable } from "./a11y.js";
import { findDossier, loadAndRenderDossier, type DossierController } from "./dossier.js";
import { initDictionaryPanel } from "./dictionary.js";
import { initSearchPanel } from "./search.js";
import { initExportPanel } from "./export.js";
import {
  APP_OFFLINE_CACHE_NAME,
  requestPersistentStorage,
  VAULT_CACHE_NAME,
} from "./abhidhamma-srs/offline-store.js";
import { MnemonicLabUI } from "./mnemonic-lab/ui.js";
import { AbhidhammavataraUI } from "./abhidhammavatara/ui.js";
import type { AvataraSectionTab } from "./abhidhammavatara/types.js";
import { initSelectionHandler, clearSelection } from "./selection.js";
import { createLogger } from "./logger.js";
import { initDonateCard } from "./donate-card.js";
import type { Manifest, SearchIndex, WorkEntry, WorkPart, Segment, TranslationLang, UiLang, CommentaryMode } from "./types.js";

const log = createLogger("app");

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Elemento #${id} não encontrado no DOM.`);
  return found as T;
}

interface AppState {
  manifest: Manifest | null;
  work: WorkEntry | null;
  partKey: string | null;
  chunkIndex: number;
  segments: Segment[];
  dossierId: string | null;
  dossierCtrl: DossierController | null;
}

const state: AppState = {
  manifest: null,
  work: null,
  partKey: null,
  chunkIndex: 0,
  segments: [],
  dossierId: null,
  dossierCtrl: null,
};

// Only called once the manifest is loaded (the router is wired after it).
function findWork(workId: string): WorkEntry | null {
  for (const group of Object.values(state.manifest!.groups)) {
    const found = group.find((w) => w.id === workId);
    if (found) return found;
  }
  return null;
}

// Only called for the work being shown, which exists in the manifest.
function getWorkGroup(workId: string): string | undefined {
  const groups = state.manifest!.groups;
  return Object.keys(groups).find((g) => groups[g]!.some((w) => w.id === workId));
}

/** "Dhammasaṅgaṇī — Aṭṭhakathā" in the interface language, or null for a text that is no longer in the library. */
function describePlace(workId: string, partKey: string): string | null {
  const work = findWork(workId);
  return work?.parts[partKey] ? `${work.title} — ${t(`part_${partKey}`, settings.uiLang)}` : null;
}

function workSupportsEs(work: WorkEntry | null): boolean {
  return Boolean(work?.languages?.includes("es"));
}

function resolveCommentaryMode(work: WorkEntry | null): CommentaryMode {
  const raw = settings.commentaryMode;
  if (!workSupportsEs(work)) {
    if (raw === "en+es") return "en+pt";
    if (raw === "es") return "pt";
  }
  return raw;
}

function commentaryModeToRenderFlags(mode: CommentaryMode): {
  showPaliOverride: boolean;
  showTranslationOverride: boolean;
  effectiveLang: TranslationLang;
} {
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

function stripTags(html: string | undefined): string {
  return (html ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
}

function updateSettingsLabels(): void {
  const group = state.work ? getWorkGroup(state.work.id) : null;
  const isCommentary = group === "comentarios";
  const paliLabelEl = document.getElementById("label-show-pali");
  const translationLabelEl = document.getElementById("label-show-translation");
  const paliCb = document.getElementById("setting-show-pali") as HTMLInputElement | null;
  const translCb = document.getElementById("setting-show-translation") as HTMLInputElement | null;

  if (isCommentary) {
    const mode = resolveCommentaryMode(state.work);
    const flags = commentaryModeToRenderFlags(mode);
    const isEsMode = mode === "en+es" || mode === "es" || (mode === "en" && settings.uiLang === "es" && workSupportsEs(state.work));
    if (paliLabelEl) paliLabelEl.textContent = t("settingShowOriginal", settings.uiLang);
    if (translationLabelEl) {
      translationLabelEl.textContent = isEsMode
        ? t("settingShowES", settings.uiLang)
        : t("settingShowPT", settings.uiLang);
    }
    if (paliCb) paliCb.checked = flags.showPaliOverride;
    if (translCb) translCb.checked = flags.showTranslationOverride;
  } else {
    if (paliLabelEl) paliLabelEl.textContent = t("settingShowPali", settings.uiLang);
    if (translationLabelEl) translationLabelEl.textContent = t("settingShowTranslation", settings.uiLang);
    if (paliCb) paliCb.checked = settings.showPali;
    if (translCb) translCb.checked = settings.showTranslation;
  }
}

function applySettingsToUI(): void {
  // Force sync legacy separate settings
  if (settings.uiLang !== settings.translationLang) {
    settings.uiLang = settings.translationLang;
    updateSettings({ uiLang: settings.translationLang });
  }
  document.documentElement.style.setProperty("--font-scale", String(settings.fontSize / 17));
  el<HTMLSelectElement>("setting-lang").value = settings.translationLang;
  updateSettingsLabels();
}

function updateHash(): void {
  const activeBtn = document.querySelector(".rail-btn.active") as HTMLElement;
  const panel = activeBtn ? (activeBtn.dataset.panel || "tipitaka") : "tipitaka";
  
  let base = `#/${panel}`;
  if (panel === "study-abhidhammavatara") {
    base = `#/study-abhidhammavatara`;
  } else if (panel !== "srs" && state.dossierId) {
    base = `#/dossier/${state.dossierId}`;
  } else if (panel !== "srs" && state.work && state.partKey && state.chunkIndex !== undefined) {
    base += `/${state.work.id}/${state.partKey}/${state.chunkIndex}`;
  }
  
  // Keep the word being looked up, so that a reload or a shared link reopens it.
  const query = panel === "dictionary" ? el<HTMLInputElement>("dict-search").value.trim() : "";
  if (query) base += `?q=${encodeURIComponent(query)}`;

  if (location.hash !== base) {
    // Avoid triggering hashchange if we're just syncing state
    // We can't easily suppress hashchange, but our hashchange handler will be smart enough
    // to not reload the text if it's already loaded.
    location.hash = base;
  }
}

function renderBreadcrumb(): void {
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
  const groupKey = Object.keys(state.manifest.groups).find((g) =>
    state.manifest?.groups[g]?.some((w) => w.id === state.work?.id)
  );
  breadcrumb.textContent = `${t(`groupTitle_${groupKey}`, settings.uiLang)} › ${state.work.title}`;
}

function renderPartTabs(): void {
  const tabsEl = el("part-tabs");
  tabsEl.innerHTML = "";
  if (!state.work) return;

  const group = getWorkGroup(state.work.id);
  if (group === "comentarios") {
    const activeMode = resolveCommentaryMode(state.work);
    const hasEs = workSupportsEs(state.work);
    const modes: Array<{ mode: CommentaryMode; labelKey: string }> = hasEs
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
      if (item.mode === activeMode) btn.classList.add("active");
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
    if (!part) continue;
    const btn = document.createElement("button");
    btn.className = "part-tab";
    btn.textContent = t(`part_${partKey}`, settings.uiLang) || part.label;
    if (partKey === state.partKey) btn.classList.add("active");
    btn.addEventListener("click", () => void selectWork(state.work!.id, partKey, 0));
    tabsEl.appendChild(btn);
  }
}

// Called by selectWork right after it has validated the work and the part.
function renderChunkIndicator(): void {
  const part = state.work!.parts[state.partKey!]!;
  const total = part.files.length;
  el("chunk-indicator").textContent = `${state.chunkIndex + 1} / ${total}`;
  el<HTMLButtonElement>("prev-chunk").disabled = state.chunkIndex <= 0;
  el<HTMLButtonElement>("next-chunk").disabled = state.chunkIndex >= total - 1;
}

function segIdToChunk(segId: number, part: WorkPart): number {
  if (part.chunkStarts && part.chunkStarts.length === part.files.length) {
    let lo = 0, hi = part.chunkStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (part.chunkStarts[mid]! <= segId) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }
  if (part.count && part.files.length > 0) {
    const size = Math.ceil(part.count / part.files.length);
    return Math.min(Math.floor((segId - 1) / size), part.files.length - 1);
  }
  return 0;
}

function closeChapterNav(): void {
  const nav = document.getElementById("chapter-nav");
  if (!nav) return;
  const list = nav.querySelector<HTMLElement>(".chapter-nav-list");
  const btn = nav.querySelector<HTMLElement>(".chapter-nav-btn");
  if (list) list.hidden = true;
  if (btn) { btn.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); }
}

function clampChapterNavList(list: HTMLElement): void {
  list.style.left = "";
  list.style.right = "";
  list.style.transform = "";
  list.style.maxHeight = "";
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (vw <= 0) return;
  const rect = list.getBoundingClientRect();
  if (rect.width <= 0) return;
  const margin = 8;
  let dx = 0;
  if (rect.left < margin) {
    dx = margin - rect.left;
  } else if (rect.right > vw - margin) {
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

function renderChapterNav(): void {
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
    list.setAttribute("role", "group"); // its items are buttons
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
      makeActivatable(li);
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
      if (opening) clampChapterNavList(list);
      e.stopPropagation();
    });

    navEl.appendChild(btn);
    navEl.appendChild(list);
    return;
  }

  if (!state.work || !state.partKey) { navEl.hidden = true; return; }
  // selectWork has validated the part before setting partKey.
  const part = state.work.parts[state.partKey]!;

  const chapters = part.toc.filter((e) => e.rend === "chapter");
  if (chapters.length === 0) { navEl.hidden = true; return; }
  navEl.hidden = false;

  const btn = document.createElement("button");
  btn.className = "chapter-nav-btn";
  btn.setAttribute("aria-expanded", "false");
  btn.innerHTML =
    `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="3" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="3" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="3" cy="18" r="1" fill="currentColor" stroke="none"/></svg>` +
    `<span>${chapters.length}</span><span class="chap-arrow">▾</span>`;

  const list = document.createElement("ul");
  list.className = "chapter-nav-list";
  list.setAttribute("role", "group"); // its items are buttons
  list.hidden = true;

  const isCommentary = getWorkGroup(state.work.id) === "comentarios";
  const commMode = isCommentary ? resolveCommentaryMode(state.work) : null;
  const segById =
    isCommentary && state.segments.length > 0
      ? new Map<number, Segment>(state.segments.map((s) => [s.id, s]))
      : null;

  for (let i = 0; i < chapters.length; i++) {
    const entry = chapters[i]!;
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
      if (commMode === "pt" && ptClean) chapLabel = ptClean;
      else if (commMode === "es" && esClean) chapLabel = esClean;
      else if (commMode === "en+pt" && ptClean && ptClean.toLowerCase() !== chapLabel.toLowerCase()) {
        chapLabel = `${chapLabel} · ${ptClean}`;
      } else if (commMode === "en+es" && esClean && esClean.toLowerCase() !== chapLabel.toLowerCase()) {
        chapLabel = `${chapLabel} · ${esClean}`;
      }
    }
    textSpan.textContent = chapLabel;
    li.appendChild(numSpan);
    li.appendChild(textSpan);
    makeActivatable(li);
    li.addEventListener("click", () => {
      closeChapterNav();
      void selectWork(state.work!.id, state.partKey!, chunkIdx, entry.id);
    });
    list.appendChild(li);
  }

  btn.addEventListener("click", (e) => {
    const opening = list.hidden !== false;
    list.hidden = !opening;
    btn.classList.toggle("open", opening);
    btn.setAttribute("aria-expanded", String(opening));
    if (opening) clampChapterNavList(list);
    e.stopPropagation();
  });

  navEl.appendChild(btn);
  navEl.appendChild(list);
}

function handleNoteHover(evt: MouseEvent | null, text?: string): void {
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
/** The text or dossier in `state` could not be loaded: a link to it must try again. */
let contentFailed = false;

function showMessage(key: string): void {
  el("content").innerHTML = `<p class="message" role="status">${t(key, settings.uiLang)}</p>`;
}

/** A link to a text that does not exist: say so, and leave no half of the previous text on screen. */
function showNotFound(): void {
  selectWorkSeq++; // a text still loading must not replace the message
  Object.assign(state, { work: null, partKey: null, segments: [], dossierId: null, dossierCtrl: null });
  el("content").classList.remove("dossier-content-mode");
  el("toc-nav").style.display = "none";
  renderBreadcrumb();
  renderPartTabs();
  renderChapterNav();
  showMessage("textNotFound");
}

async function selectWork(workId: string, partKey: string, chunkIndex: number, segId?: number | null): Promise<void> {
  const work = findWork(workId);
  if (!work) {
    log.warn(`obra desconhecida: ${workId}`);
    showNotFound();
    return;
  }
  const part = work.parts[partKey];
  if (!part) {
    log.warn(`parte desconhecida: ${workId}/${partKey}`);
    showNotFound();
    return;
  }

  const reqSeq = ++selectWorkSeq;
  contentFailed = false;
  state.dossierId = null;
  state.dossierCtrl = null;
  state.work = work;
  state.partKey = partKey;
  state.chunkIndex = Math.max(0, Math.min(Math.trunc(chunkIndex), part.files.length - 1));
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

  let loadedSegments: Segment[];
  try {
    loadedSegments = await loadChunk(workId, partKey, fileName);
  } catch (err) {
    if (reqSeq !== selectWorkSeq) return;
    log.error("não foi possível carregar o fragmento", err);
    showMessage("loadFailed");
    contentFailed = true;
    return;
  }

  if (reqSeq !== selectWorkSeq) return;
  state.segments = loadedSegments;

  renderChapterNav();
  rerenderContent();

  if (segId != null) {
    const target = el("content").querySelector<HTMLElement>(`.seg[data-seg-id="${segId}"]`);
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
    title: describePlace(workId, partKey)!,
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
      if (collapseBtn) collapseBtn.textContent = "›";
    }
  }
}

async function selectDossier(dossierId: string, passageNum?: number | null): Promise<void> {
  const entry = findDossier(dossierId);
  if (!entry) {
    log.warn(`dossiê desconhecido: ${dossierId}`);
    showNotFound();
    return;
  }

  const reqSeq = ++selectWorkSeq;
  contentFailed = false;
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
    const ctrl = await loadAndRenderDossier(
      entry.id,
      contentEl,
      settings.uiLang,
      passageNum,
      () => reqSeq !== selectWorkSeq
    );
    if (reqSeq !== selectWorkSeq) return;
    state.dossierCtrl = ctrl;
  } catch (err) {
    if (reqSeq !== selectWorkSeq) return;
    log.error("não foi possível carregar o dossiê", err);
    showMessage("loadFailed");
    contentFailed = true;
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
      if (collapseBtn) collapseBtn.textContent = "›";
    }
  }
}

function renderHistory(): void {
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
    // The stored title is in the language of that visit.
    div.textContent = describePlace(entry.workId, entry.partKey) ?? entry.title;
    div.addEventListener("click", () => void selectWork(entry.workId, entry.partKey, entry.chunk));
    listEl.appendChild(div);
  }
}

function renderBookmarks(): void {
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
    // Bookmarks made before this was fixed stored the paragraph's markup.
    div.textContent = stripTags(entry.snippet) || (describePlace(entry.workId, entry.partKey) ?? entry.workId);
    div.addEventListener("click", () => void selectWork(entry.workId, entry.partKey, entry.chunk, entry.segId));
    listEl.appendChild(div);
  }
}

let switchPanel: ((target: string, skipHashUpdate?: boolean) => void) | undefined;
let collapseSidePanel: (() => void) | undefined;

function wireIconRail(): void {
  const buttons = document.querySelectorAll<HTMLButtonElement>(".rail-btn");
  const panels = document.querySelectorAll<HTMLElement>(".panel");
  const sidePanel = el("side-panel");
  const collapseBtn = el("panel-collapse") as HTMLButtonElement;
  const root = document.documentElement;
  const MAX_W = 450;

  let collapseTimer: ReturnType<typeof setTimeout> | null = null;

  function clearCollapseTimer(): void {
    if (collapseTimer !== null) {
      clearTimeout(collapseTimer);
      collapseTimer = null;
    }
  }

  function currentRenderedW(): number {
    return sidePanel.getBoundingClientRect().width;
  }

  function doCollapse(): void {
    clearCollapseTimer();
    const w = currentRenderedW();
    if (w > 0) storePanelWidth(w);
    sidePanel.classList.add("collapsed");
    collapseBtn.textContent = "›";
    collapseTimer = setTimeout(() => {
      collapseTimer = null;
      if (sidePanel.classList.contains("collapsed")) {
        root.style.setProperty("--panel-w", "0px");
      }
    }, 160);
  }

  function doExpand(): void {
    clearCollapseTimer();
    expandSidePanel();
  }
  collapseSidePanel = doCollapse;

  const savedW = storedPanelWidth();
  if (savedW !== null) root.style.setProperty("--panel-w", `${savedW}px`);

  const FULLSCREEN_PANELS = new Set(["srs", "abhidhamma-srs", "mnemonic-srs", "study-abhidhammavatara"]);
  const COMPANION_PANELS = new Set(["dictionary"]);
  const readerHeader = el("reader-header");
  const readerContent = el("content");
  const tocNav = el("toc-nav");
  const readerSrs = el("reader-srs");
  const readerAvatara = document.getElementById("reader-avatara");

  function toggleReaderOverlay(target: string | undefined): void {
    const isFullscreen = target && FULLSCREEN_PANELS.has(target);
    readerHeader.style.display = isFullscreen ? "none" : "";
    readerContent.style.display = isFullscreen ? "none" : "";
    tocNav.style.display = isFullscreen || state.dossierId ? "none" : "";
    const isSrsOverlay =
      target === "srs" || target === "abhidhamma-srs" || target === "mnemonic-srs";
    readerSrs.style.display = isSrsOverlay ? "flex" : "none";
    readerAvatara!.style.display = target === "study-abhidhammavatara" ? "flex" : "none";
  }

  switchPanel = (target: string, skipHashUpdate = false) => {
      const isMobile = window.innerWidth <= 860;
      const isFullscreen = FULLSCREEN_PANELS.has(target);
      // Companion panels (e.g. the dictionary) open beside the Abhidhammāvatāra
      // study view instead of replacing it, so the learner can look words up
      // while staying on the current verse/question.
      const keepAvatara =
        COMPANION_PANELS.has(target) && !!readerAvatara && readerAvatara.style.display === "flex";

      if (isFullscreen) {
        if (!sidePanel.classList.contains("collapsed")) doCollapse();
      } else {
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
      const panelIdTarget =
        target === "abhidhamma-srs" || target === "mnemonic-srs"
          ? "panel-srs"
          : `panel-${target}`;
      panels.forEach((p) => p.classList.toggle("active", p.id === panelIdTarget));
      if (keepAvatara) {
        // Keep the study overlay visible and the rail hinting where the reader is.
        document.querySelector('.rail-btn[data-panel="study-abhidhammavatara"]')?.classList.add("companion-of");
        // The only companion panel is the dictionary, so focus its search box.
        setTimeout(() => document.getElementById("dict-search")?.focus({ preventScroll: true }), 0);
        // Leave the hash on #/study-abhidhammavatara/... so reloads and the
        // hashchange router keep the study view.
        return;
      }
      document.querySelectorAll(".rail-btn.companion-of").forEach((b) => b.classList.remove("companion-of"));
      toggleReaderOverlay(target);
      if (target === "srs" || target === "mnemonic-srs" || target === "abhidhamma-srs") {
        setSrsModeGlobal?.("mnemonic", false);
      } else if (target === "study-abhidhammavatara") {
        ensureAvataraMounted();
      }
      if (target === "export" && state.work) {
        const exportWorkSel = document.getElementById("export-work") as HTMLSelectElement | null;
        if (exportWorkSel && Array.from(exportWorkSel.options).some((o) => o.value === state.work!.id)) {
          if (exportWorkSel.value !== state.work.id) {
            exportWorkSel.value = state.work.id;
            exportWorkSel.dispatchEvent(new Event("change"));
          }
        }
      }
      if (!skipHashUpdate) updateHash();
  };

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.panel;
      if (!target) return;
      if (btn.classList.contains("active") && !sidePanel.classList.contains("collapsed")) {
        doCollapse();
        return;
      }
      switchPanel?.(target);
    });
  });

  collapseBtn.addEventListener("click", () => {
    if (sidePanel.classList.contains("collapsed")) doExpand();
    else doCollapse();
  });

  const sideCloseBtn = document.getElementById("side-panel-close");
  sideCloseBtn?.addEventListener("click", () => {
    if (!sidePanel.classList.contains("collapsed")) doCollapse();
  });

  const resizer = el("panel-resizer");
  let isResizing = false;
  let resizeStartX = 0;
  let resizeStartW = 0;

  resizer.addEventListener("mousedown", (e: MouseEvent) => {
    clearCollapseTimer();
    isResizing = true;
    resizeStartX = e.clientX;
    resizeStartW = currentRenderedW();
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    e.preventDefault();
  });

  document.addEventListener("mousemove", (e: MouseEvent) => {
    if (!isResizing) return;
    const dynamicMax = Math.min(MAX_W, window.innerWidth - 120);
    const newW = Math.max(0, Math.min(dynamicMax, resizeStartW + e.clientX - resizeStartX));
    const snap = newW < 60 ? 0 : newW;
    root.style.setProperty("--panel-w", snap + "px");
    if (snap === 0) {
      sidePanel.classList.add("collapsed");
      collapseBtn.textContent = "›";
    } else {
      sidePanel.classList.remove("collapsed");
      collapseBtn.textContent = "‹";
    }
  });

  document.addEventListener("mouseup", () => {
    if (!isResizing) return;
    isResizing = false;
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    const finalW = currentRenderedW();
    if (finalW >= PANEL_MIN_W) storePanelWidth(finalW);
  });
}

function rerenderContent(): void {
  const content = el("content");
  const savedScroll = content.scrollTop;

  clearSelection();
  if (!state.work || !state.partKey || !state.segments.length) return;
  const work = state.work;
  const partKey = state.partKey;

  const group = getWorkGroup(work.id);
  const isCommentary = group === "comentarios";
  const commFlags = isCommentary ? commentaryModeToRenderFlags(resolveCommentaryMode(work)) : null;

  renderSegments(state.segments, content, {
    onNoteHover: handleNoteHover,
    isCommentary,
    ...(commFlags ?? {}),
    isBookmarked: (segId) => isBookmarked(work.id, partKey, state.chunkIndex, segId),
    onBookmarkToggle: (seg) => {
      const active = toggleBookmark({
        workId: work.id,
        partKey,
        segId: seg.id,
        chunk: state.chunkIndex,
        snippet: stripTags(seg.pali || seg[settings.translationLang]).slice(0, 80),
      });
      renderBookmarks();
      return active;
    },
  });

  applyStaticI18n();

  // Restore scroll position only when non-zero (preserves position on settings re-render).
  // When savedScroll=0 (fresh content load), skip restoration so that selectWork's
  // scrollIntoView for ?seg=N deep-links is not overridden.
  if (savedScroll > 0) {
    setTimeout(() => { content.scrollTop = savedScroll; }, 0);
  }
}

let deferredPrompt: any = (window as any).__deferredPwaPrompt ?? null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  (window as any).__deferredPwaPrompt = e;
  const installContainer = document.getElementById('pwa-install-container');
  if (installContainer) installContainer.style.display = 'block';
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  (window as any).__deferredPwaPrompt = null;
  const installContainer = document.getElementById('pwa-install-container');
  if (installContainer) installContainer.style.display = 'none';
});

async function cacheAllForOffline(btn: HTMLButtonElement): Promise<void> {
  if (!('caches' in window)) return;
  const origHtml = btn.innerHTML;
  btn.disabled = true;
  try {
    void requestPersistentStorage();
    const cache = await caches.open(APP_OFFLINE_CACHE_NAME);
    const urls = [...CORE_ASSETS];
    // The offline button is only shown once the manifest has loaded.
    for (const group of Object.values(state.manifest!.groups)) {
      for (const work of group) {
        for (const part of Object.values(work.parts)) {
          for (const file of part.files || []) {
            urls.push(`./data/works/${work.id}/${file}`);
          }
        }
      }
    }
    const searchIndex = (await (await fetch("./data/search/index.json")).json()) as SearchIndex;
    for (const file of Object.values(searchIndex.shards)) urls.push(`./data/search/${file}`);
    for (let n = 0; n < searchIndex.blocks; n++) urls.push(`./data/search/segments_${n}.json`);
    const total = urls.length;
    let done = 0;
    let missing = 0;
    const BATCH = 6;
    for (let i = 0; i < total; i += BATCH) {
      const slice = urls.slice(i, i + BATCH);
      await Promise.all(
        slice.map(async (u) => {
          try {
            const existing = await cache.match(u);
            if (!existing) {
              const r = await fetch(u);
              if (!r.ok) throw new Error(`HTTP ${r.status}`);
              await cache.put(u, r);
            }
          } catch (err) {
            missing++;
            log.warn(`not stored for offline use: ${u}`, err);
          }
        })
      );
      done = Math.min(total, i + slice.length);
      const pct = Math.round((done / total) * 100);
      btn.innerHTML = `<span style="font-size: 16px;">⏳</span> Offline (${pct}%)`;
    }
    if (missing > 0) throw new Error(`${missing} of ${total} files missing`);
    btn.innerHTML = `<span style="font-size: 18px;">✅</span> Offline 100%`;
  } catch (err) {
    log.warn("offline copy incomplete", err);
    btn.textContent = `⚠ ${t("offlineIncomplete", settings.uiLang)}`;
  }
  setTimeout(() => {
    btn.disabled = false;
    btn.innerHTML = origHtml;
  }, 3500);
}

function wireSettingsPanel(): void {
  const installContainer = document.getElementById('pwa-install-container');
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    (navigator as any).standalone === true;
  if (installContainer && isStandalone) {
    installContainer.style.display = 'none';
  } else if (installContainer && 'caches' in window && !('onbeforeinstallprompt' in window)) {
    // Safari/iOS and Firefox never fire beforeinstallprompt: still offer the manual "cache for offline" action.
    installContainer.style.display = 'block';
  }

  const installBtn = document.getElementById('btn-install-pwa') as HTMLButtonElement | null;
  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      const promptEvent = deferredPrompt || (window as any).__deferredPwaPrompt;
      if (promptEvent) {
        promptEvent.prompt();
        const { outcome } = await promptEvent.userChoice;
        deferredPrompt = null;
        (window as any).__deferredPwaPrompt = null;
        if (outcome === 'accepted') {
          if (installContainer) installContainer.style.display = 'none';
          return;
        }
      }
      await cacheAllForOffline(installBtn);
    });
  }
  const langSelect = el<HTMLSelectElement>("setting-lang");
  langSelect.addEventListener("change", () => {
    const newLang = langSelect.value as TranslationLang;
    let nextCommMode = settings.commentaryMode;
    if (newLang === "es") {
      if (nextCommMode === "en+pt") nextCommMode = "en+es";
      else if (nextCommMode === "pt") nextCommMode = "es";
    } else if (newLang === "pt") {
      if (nextCommMode === "en+es") nextCommMode = "en+pt";
      else if (nextCommMode === "es") nextCommMode = "pt";
    }
    updateSettings({
      translationLang: newLang,
      uiLang: newLang as UiLang,
      commentaryMode: nextCommMode,
    });
    rerenderContent();
    refreshLocalizedUI();
    window.dispatchEvent(new Event("languageChanged"));
  });

  el("font-inc").addEventListener("click", () => {
    updateSettings({ fontSize: Math.min(settings.fontSize + 1, MAX_FONT_SIZE) });
    applySettingsToUI();
  });
  el("font-dec").addEventListener("click", () => {
    updateSettings({ fontSize: Math.max(settings.fontSize - 1, MIN_FONT_SIZE) });
    applySettingsToUI();
  });

  const handleCommentaryCheckboxChange = (changed: "pali" | "transl") => {
    const curMode = resolveCommentaryMode(state.work);
    const hasEs = workSupportsEs(state.work);
    const targetTransl: "pt" | "es" =
      hasEs && (curMode === "en+es" || curMode === "es" || settings.translationLang === "es") ? "es" : "pt";
    let pChecked = showPali.checked;
    let tChecked = showTranslation.checked;
    if (!pChecked && !tChecked) {
      if (changed === "pali") tChecked = true;
      else pChecked = true;
    }
    let nextMode: CommentaryMode = "en+pt";
    if (pChecked && tChecked) nextMode = targetTransl === "es" ? "en+es" : "en+pt";
    else if (pChecked && !tChecked) nextMode = "en";
    else nextMode = targetTransl;
    updateSettings({ commentaryMode: nextMode });
    renderPartTabs();
    renderChapterNav();
    rerenderContent();
  };

  const showPali = el<HTMLInputElement>("setting-show-pali");
  showPali.addEventListener("change", () => {
    if (state.work && getWorkGroup(state.work.id) === "comentarios") {
      handleCommentaryCheckboxChange("pali");
      return;
    }
    // Hiding one line shows the other: with both off there would be nothing to read.
    updateSettings({ showPali: showPali.checked, showTranslation: settings.showTranslation || !showPali.checked });
    updateSettingsLabels();
    rerenderContent();
  });

  const showTranslation = el<HTMLInputElement>("setting-show-translation");
  showTranslation.addEventListener("change", () => {
    if (state.work && getWorkGroup(state.work.id) === "comentarios") {
      handleCommentaryCheckboxChange("transl");
      return;
    }
    updateSettings({ showTranslation: showTranslation.checked, showPali: settings.showPali || !showTranslation.checked });
    updateSettingsLabels();
    rerenderContent();
  });
}

function applyStaticI18n(): void {
  document.documentElement.lang = settings.uiLang;
  document.querySelectorAll<HTMLElement>("[data-i18n]").forEach((node) => {
    const key = node.dataset.i18n;
    if (key) {
      const value = t(key, settings.uiLang);
      if (node.hasAttribute("data-i18n-html")) node.innerHTML = value;
      else node.textContent = value;
    }
  });
  document.querySelectorAll<HTMLInputElement>("[data-i18n-placeholder]").forEach((node) => {
    const key = node.dataset.i18nPlaceholder;
    if (key) node.placeholder = t(key, settings.uiLang);
  });
  document.querySelectorAll<HTMLElement>("[data-i18n-title]").forEach((node) => {
    const key = node.dataset.i18nTitle;
    if (key) node.title = t(key, settings.uiLang);
  });
  document.querySelectorAll<HTMLElement>("[data-i18n-aria-label]").forEach((node) => {
    const key = node.dataset.i18nAriaLabel;
    if (key) node.setAttribute("aria-label", t(key, settings.uiLang));
  });
  updateSettingsLabels();
}

let mnemonicLabInstance: MnemonicLabUI | null = null;
let avataraStudyInstance: AbhidhammavataraUI | null = null;

function ensureAvataraMounted(): AbhidhammavataraUI | null {
  if (avataraStudyInstance) return avataraStudyInstance;
  const avataraMount = document.getElementById("reader-avatara")!; // always in index.html
  avataraStudyInstance = new AbhidhammavataraUI(avataraMount, settings.uiLang, {
    onRouteTabChange: (tab) => {
      history.replaceState(null, "", `#/study-abhidhammavatara/${tab}`);
    },
  });
  avataraStudyInstance.init();
  return avataraStudyInstance;
}

function refreshLocalizedUI(): void {
  applyStaticI18n();
  updateSettingsLabels();
  const welcomeTextEl = document.querySelector<HTMLElement>("#content .welcome-text");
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
  // Only reached from the language handler, which is attached once the manifest has loaded.
  renderTree(
    state.manifest!,
    el("tree"),
    (workId, partKey, chunkIndex) => void selectWork(workId, partKey, chunkIndex),
    (dossierId) => void selectDossier(dossierId)
  );
  if (state.work && state.partKey) {
    markActiveLeaf(el("tree"), state.work.id, state.partKey);
  } else if (state.dossierId) {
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
    initExportPanel(state.manifest!, exportBody, () => state.work?.id ?? null);
  }
}

function wireChunkNav(): void {
  el("prev-chunk").addEventListener("click", () => {
    if (state.work && state.partKey && state.chunkIndex > 0) {
      void selectWork(state.work.id, state.partKey, state.chunkIndex - 1);
    }
  });
  el("next-chunk").addEventListener("click", () => {
    if (!state.work || !state.partKey) return;
    const part = state.work.parts[state.partKey];
    if (part && state.chunkIndex < part.files.length - 1) {
      void selectWork(state.work.id, state.partKey, state.chunkIndex + 1);
    }
  });
}

let setSrsModeGlobal: ((mode: string, updateHashRoute?: boolean) => void) | null = null;

function wireSrsNavigation(): void {
  const menuItems = document.querySelectorAll<HTMLButtonElement>(".srs-menu-item, .srs-tab-btn");
  const mnemonicPanel = document.getElementById("srs-mnemonic-main");

  const setMode = (_mode: string, updateHashRoute = true) => {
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

interface Route {
  panel: string;
  workId?: string;
  partKey?: string;
  chunkIndex?: number;
  segId?: number;
  dossierId?: string;
  passageNum?: number;
  q?: string;
  avataraTab?: AvataraSectionTab;
}

function parseHash(): Route | null {
  const hash = location.hash.replace(/^#\/?/, "");
  if (!hash) return null;
  
  const parts = (hash.split("?")[0] || "").split("/").filter(Boolean);
  if (parts.length === 0) return null;
  
  let panel = "tipitaka";
  let workId, partKey, chunkIndexStr;
  let dossierId: string | undefined;
  let avataraTab: AvataraSectionTab | undefined;
  
  const knownPanels = new Set(["tipitaka", "dictionary", "history", "search", "settings", "export", "srs", "abhidhamma-srs", "mnemonic-srs", "study-abhidhammavatara"]);
  if (parts[0] === "dossier" && parts[1]) {
    parts.shift();
    dossierId = parts.shift();
    panel = "tipitaka";
  } else if (parts[0] === "study-abhidhammavatara") {
    const sub = parts[1];
    parts.shift();
    panel = "study-abhidhammavatara";
    if (sub === "game" || sub === "study" || sub === "synthesis" || sub === "quest" || sub === "anki") {
      parts.shift();
      avataraTab = sub;
    }
  } else if (parts[0] === "srs" && parts[1] === "abhidhamma") {
    parts.shift();
    parts.shift();
    panel = "abhidhamma-srs";
  } else if ((parts[0] === "srs" || parts[0] === "tools") && parts[1] === "mnemonic") {
    parts.shift();
    parts.shift();
    panel = "mnemonic-srs";
  } else if (parts[0] && knownPanels.has(parts[0])) {
    panel = parts.shift() as string;
  }
  
  if (!dossierId && parts.length >= 3) {
    [workId, partKey, chunkIndexStr] = parts;
  }

  const route: Route = { panel };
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
    // A malformed hash segment (e.g. "#/…/abc") would otherwise yield NaN and leave the reader stuck on "Loading…".
    route.chunkIndex = Number.isFinite(parsedChunk) ? Math.trunc(parsedChunk) : 0;
  }
  
  const queryPart = location.hash.split('?')[1];
  const urlParams = new URLSearchParams(queryPart || "");
  if (urlParams.has("seg")) {
    const s = parseInt(urlParams.get("seg")!, 10);
    if (!isNaN(s)) route.segId = s;
  }
  if (urlParams.has("p")) {
    const p = parseInt(urlParams.get("p")!, 10);
    if (!isNaN(p)) route.passageNum = p;
  }
  if (urlParams.has("q")) {
    route.q = urlParams.get("q")!;
  }
  return route;
}

/** "?q=" opens the dictionary or the search with that word. */
function applyQuery(route: Route): void {
  const id = route.panel === "dictionary" ? "dict-search" : route.panel === "search" ? "search-input" : null;
  if (!id || !route.q) return;
  const input = el<HTMLInputElement>(id);
  if (input.value.trim() === route.q) return;
  input.value = route.q;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function wireRouting(): void {
  window.addEventListener("hashchange", () => {
    const route = parseHash();
    if (!route) return;
    applyQuery(route);
    
    // Check panel switch
    const activeBtn = document.querySelector(".rail-btn.active") as HTMLElement;
    if (
      !activeBtn ||
      activeBtn.dataset.panel !== route.panel ||
      route.panel === "srs" ||
      route.panel === "abhidhamma-srs" ||
      route.panel === "mnemonic-srs" ||
      route.panel === "study-abhidhammavatara"
    ) {
       switchPanel?.(route.panel, true);
    }
    if (route.panel === "study-abhidhammavatara" && route.avataraTab) {
      ensureAvataraMounted()?.setTab(route.avataraTab, false);
    }

    if (route.dossierId) {
      if (state.dossierId === route.dossierId && !contentFailed) {
        if (route.passageNum != null) {
          if (window.innerWidth <= 860) collapseSidePanel?.();
          state.dossierCtrl?.scrollToPassage(route.passageNum);
        }
      } else {
        void selectDossier(route.dossierId, route.passageNum);
      }
      return;
    }
    
    if (route.workId && route.partKey && route.chunkIndex !== undefined) {
      if (state.work?.id === route.workId && state.partKey === route.partKey && state.chunkIndex === route.chunkIndex && !contentFailed) {
         if (route.segId != null) {
            if (window.innerWidth <= 860) {
              collapseSidePanel?.();
            }
            const target = el("content").querySelector<HTMLElement>(`.seg[data-seg-id="${route.segId}"]`);
            if (target) {
              target.scrollIntoView({ block: "center" });
              target.classList.add("seg-flash");
              setTimeout(() => target.classList.remove("seg-flash"), 1600);
            }
         }
      } else {
         void selectWork(route.workId as string, route.partKey as string, route.chunkIndex as number, route.segId);
      }
    }
  });
}

function renderWelcome(): void {
  const contentEl = el("content");
  contentEl.classList.remove("dossier-content-mode");
  contentEl.innerHTML = `
    <div class="welcome">
      <img src="img/logo.png" alt="Dhammacakka" class="welcome-logo" />
      <p class="welcome-text">${t("welcomeBody", settings.uiLang)}</p>
    </div>`;
}

async function init(): Promise<void> {
  if ('serviceWorker' in navigator) {
    if ('caches' in window) {
      caches.keys().then((keys) => {
        for (const k of keys) {
          if (k !== APP_OFFLINE_CACHE_NAME && k !== VAULT_CACHE_NAME) void caches.delete(k);
        }
      }).catch(() => {});
    }
    const { serviceWorker } = navigator;
    serviceWorker.register('service-worker.js').then((reg) => {
      // Offline there is nothing to update from.
      reg?.update().catch(() => {});
    }).catch((err) => {
      console.error('Service Worker registration failed: ', err);
    });
    // Once the page has settled, let the worker store the whole library for offline reading.
    setTimeout(() => {
      serviceWorker.ready?.then((reg) => reg.active?.postMessage({ type: "precache-corpus" })).catch(() => {});
    }, 10_000);
  }

  try {
    const res = await fetch("data/manifest.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.manifest = (await res.json()) as Manifest;
  } catch (err) {
    log.error("falha ao carregar manifest.json — o site não pode continuar", err);
    showMessage("loadFailed");
    return;
  }

  applySettingsToUI();
  applyStaticI18n();
  renderTree(
    state.manifest,
    el("tree"),
    (workId, partKey, chunkIndex) => void selectWork(workId, partKey, chunkIndex),
    (dossierId) => void selectDossier(dossierId)
  );
  renderBreadcrumb();
  renderHistory();
  renderBookmarks();
  wireIconRail();
  wireSettingsPanel();
  wireChunkNav();
  wireRouting();
  document.addEventListener("click", closeChapterNav);
  initDictionaryPanel(el<HTMLInputElement>("dict-search"), el("dict-results"));
  initSearchPanel(
    el<HTMLInputElement>("search-input"),
    el("search-results"),
    (hit) => void selectWork(hit.workId, hit.partKey, hit.chunk, hit.segId),
    (hit) => describePlace(hit.workId, hit.partKey) ?? hit.workId
  );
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
    applyQuery(route);
    if (route.panel !== "tipitaka") {
       switchPanel?.(route.panel, true);
    }
    if (route.panel === "study-abhidhammavatara" && route.avataraTab) {
      ensureAvataraMounted()?.setTab(route.avataraTab, false);
    }
    if (route.dossierId) {
      await selectDossier(route.dossierId, route.passageNum);
    } else if (route.workId && route.partKey && route.chunkIndex !== undefined) {
      await selectWork(route.workId as string, route.partKey as string, route.chunkIndex as number, route.segId);
    } else {
      renderWelcome();
    }
  } else {
    renderWelcome();
  }
}

void init();
initDonateCard();

// --- ABHIDHAMMIKA INTERLOCUTOR LAZY LOADING ---
const toggleInterlocutorBtn = document.getElementById('btn-toggle-interlocutor');
const interlocutorContainer = document.getElementById('interlocutor-container');

if (toggleInterlocutorBtn && interlocutorContainer) {
    let isInterlocutorLoaded = false;
    let isInterlocutorLoading = false;
    toggleInterlocutorBtn.addEventListener('click', async () => {
        // A second click while the module loads would open the panel and close it again.
        if (isInterlocutorLoading) return;
        if (!isInterlocutorLoaded) {
            isInterlocutorLoading = true;
            toggleInterlocutorBtn.textContent = t('debate_btn_loading', settings.uiLang);
            try {
                // Dynamically import the isolated UI module
                const { initInterlocutorPanel } = await import('./ai-feature/ui.js');
                initInterlocutorPanel(interlocutorContainer);
                isInterlocutorLoaded = true;
            } catch (err) {
                console.error('Failed to load Abhidhammika Interlocutor:', err);
                toggleInterlocutorBtn.textContent = t('debate_btn_error', settings.uiLang);
                return;
            } finally {
                isInterlocutorLoading = false;
            }
        }
        
        // Toggle visibility
        if (interlocutorContainer.style.display === 'none') {
            interlocutorContainer.style.display = 'block';
            toggleInterlocutorBtn.textContent = t('debate_btn_close', settings.uiLang);
            toggleInterlocutorBtn.setAttribute('aria-expanded', 'true');
        } else {
            interlocutorContainer.style.display = 'none';
            toggleInterlocutorBtn.textContent = t('debate_btn_open', settings.uiLang);
            toggleInterlocutorBtn.setAttribute('aria-expanded', 'false');
        }
    });
}
