import { t } from "./i18n.js";
import { settings } from "./state.js";
import { createLogger } from "./logger.js";

/** Calendar day (YYYY-MM-DD) in the user's local timezone — streak/daily counters roll over at local midnight, not UTC. */
function localDayString(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Local calendar day preceding the one containing `ms` (calendar arithmetic, DST-safe). */
function previousLocalDayString(ms: number): string {
  const d = new Date(ms);
  d.setDate(d.getDate() - 1);
  return localDayString(d.getTime());
}

const log = createLogger("srs");

// ── SM-2 Algorithm Types ─────────────────────────────────────────────────────

interface SrsCard {
  id: string;
  interval: number;
  repetitions: number;
  easeFactor: number;
  nextReview: number;
  lastReview: number;
}

interface VocabCard {
  id: string;
  h: string;
  pos: string;
  freq: number;
  vibFreq: number;
  en: string;
  pt: string;
  es: string;
  usage: string;
  grammar: string;
  root?: string;
  compounds?: string[];
  rank: number;
}

interface VocabData {
  meta: { count: number };
  cards: VocabCard[];
}

// ── Persistence ──────────────────────────────────────────────────────────────

const SRS_KEY = "atp.srs.v1";
const SRS_STATS_KEY = "atp.srs.stats.v1";

interface SrsStats {
  totalReviewed: number;
  streak: number;
  lastSessionDate: string;
  correctToday: number;
  totalToday: number;
}

function loadSrsState(): Map<string, SrsCard> {
  try {
    const raw = localStorage.getItem(SRS_KEY);
    if (!raw) return new Map();
    const arr = JSON.parse(raw) as SrsCard[];
    if (!Array.isArray(arr)) return new Map();
    return new Map(arr.map((c) => [c.id, c]));
  } catch {
    return new Map();
  }
}

function saveSrsState(state: Map<string, SrsCard>): void {
  try {
    localStorage.setItem(SRS_KEY, JSON.stringify([...state.values()]));
  } catch (err) {
    log.warn("Failed to save SRS state", err);
  }
}

export function loadStats(): SrsStats {
  try {
    const raw = localStorage.getItem(SRS_STATS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SrsStats> | null;
      if (parsed && typeof parsed === "object") {
        const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
        return {
          totalReviewed: num(parsed.totalReviewed),
          streak: num(parsed.streak),
          lastSessionDate: typeof parsed.lastSessionDate === "string" ? parsed.lastSessionDate : "",
          correctToday: num(parsed.correctToday),
          totalToday: num(parsed.totalToday),
        };
      }
    }
  } catch { /* ignore */ }
  return { totalReviewed: 0, streak: 0, lastSessionDate: "", correctToday: 0, totalToday: 0 };
}

export function saveStats(stats: SrsStats): void {
  try {
    localStorage.setItem(SRS_STATS_KEY, JSON.stringify(stats));
  } catch { /* ignore */ }
}

// ── SM-2 Algorithm ───────────────────────────────────────────────────────────

export function sm2(card: SrsCard, quality: number): SrsCard {
  const now = Date.now();
  let { interval, repetitions, easeFactor } = card;

  if (quality < 3) {
    // Failed: reset
    repetitions = 0;
    interval = 1;
  } else {
    // Passed
    if (repetitions === 0) {
      interval = 1;
    } else if (repetitions === 1) {
      interval = 6;
    } else {
      interval = Math.round(interval * easeFactor);
    }
    repetitions += 1;
  }

  // Update ease factor
  easeFactor = easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  if (easeFactor < 1.3) easeFactor = 1.3;

  return {
    id: card.id,
    interval,
    repetitions,
    easeFactor,
    nextReview: now + interval * 86400000, // days to ms
    lastReview: now,
  };
}

function getDefaultCard(id: string): SrsCard {
  return {
    id,
    interval: 0,
    repetitions: 0,
    easeFactor: 2.5,
    nextReview: 0,
    lastReview: 0,
  };
}

// ── Data Loading ─────────────────────────────────────────────────────────────

let vocabData: VocabCard[] | null = null;

async function loadVocab(): Promise<VocabCard[]> {
  if (vocabData) return vocabData;
  try {
    const res = await fetch("data/srs/vocabulary.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as VocabData;
    vocabData = data.cards;
    log.info(`Loaded ${vocabData.length} vocabulary cards`);
    return vocabData;
  } catch (err) {
    log.error("Failed to load SRS vocabulary", err);
    return [];
  }
}

// ── Queue Management ─────────────────────────────────────────────────────────

function getDueCards(vocab: VocabCard[], srsState: Map<string, SrsCard>, limit: number): VocabCard[] {
  const now = Date.now();
  const due: VocabCard[] = [];
  const newCards: VocabCard[] = [];

  for (const card of vocab) {
    const state = srsState.get(card.id);
    if (!state) {
      newCards.push(card); // New card
    } else if (state.nextReview <= now) {
      due.push(card); // Due for review
    }
  }

  // Prioritize due cards, then add new cards sorted by frequency rank (ascending)
  newCards.sort((a, b) => a.rank - b.rank);
  const result = [...due];
  if (result.length < limit) {
    result.push(...newCards.slice(0, limit - result.length));
  }
  return result.slice(0, limit);
}

// ── UI ───────────────────────────────────────────────────────────────────────

const DAILY_LIMIT = 20;

export function initSrsPanel(container: HTMLElement): void {
  let srsState = loadSrsState();
  let stats = loadStats();
  let queue: VocabCard[] = [];
  let currentIndex = 0;
  let isFlipped = false;
  let viewState: "loading" | "nodata" | "card" | "complete" = "loading";

  // Check streak
  const today = localDayString(Date.now());
  if (stats.lastSessionDate !== today) {
    const yesterday = previousLocalDayString(Date.now());
    if (stats.lastSessionDate !== yesterday) stats.streak = 0;
    stats.correctToday = 0;
    stats.totalToday = 0;
  }

  // DOM structure
  container.innerHTML = "";

  // Stats bar
  const statsBar = document.createElement("div");
  statsBar.className = "srs-stats";
  container.appendChild(statsBar);

  // Card container
  const cardWrap = document.createElement("div");
  cardWrap.className = "srs-card-wrap";
  container.appendChild(cardWrap);

  const cardEl = document.createElement("div");
  cardEl.className = "srs-card";
  cardWrap.appendChild(cardEl);

  const frontEl = document.createElement("div");
  frontEl.className = "srs-front";
  cardEl.appendChild(frontEl);

  const backEl = document.createElement("div");
  backEl.className = "srs-back";
  backEl.style.display = "none";
  cardEl.appendChild(backEl);

  // Rating buttons
  const ratingBar = document.createElement("div");
  ratingBar.className = "srs-ratings";
  ratingBar.style.display = "none";
  container.appendChild(ratingBar);

  const ratings = [
    { q: 0, label: () => t("srsAgain", settings.uiLang), cls: "srs-btn-again" },
    { q: 3, label: () => t("srsHard", settings.uiLang), cls: "srs-btn-hard" },
    { q: 4, label: () => t("srsGood", settings.uiLang), cls: "srs-btn-good" },
    { q: 5, label: () => t("srsEasy", settings.uiLang), cls: "srs-btn-easy" },
  ];

  const ratingBtns: { btn: HTMLButtonElement; label: () => string }[] = [];
  for (const r of ratings) {
    const btn = document.createElement("button");
    btn.className = `srs-btn ${r.cls}`;
    btn.textContent = r.label();
    btn.addEventListener("click", () => handleRating(r.q));
    ratingBar.appendChild(btn);
    ratingBtns.push({ btn, label: r.label });
  }

  // Progress bar
  const progressWrap = document.createElement("div");
  progressWrap.className = "srs-progress-wrap";
  container.appendChild(progressWrap);

  const progressBar = document.createElement("div");
  progressBar.className = "srs-progress-bar";
  progressWrap.appendChild(progressBar);

  const progressText = document.createElement("div");
  progressText.className = "srs-progress-text";
  // Sibling (not child) of the 6px-high, overflow:hidden bar — otherwise the counter was clipped/invisible.
  container.appendChild(progressText);

  // Empty state
  const emptyEl = document.createElement("div");
  emptyEl.className = "srs-empty";
  emptyEl.style.display = "none";
  container.appendChild(emptyEl);

  // ── Functions ──

  function updateStatsBar(): void {
    const learned = srsState.size;
    const retention = stats.totalToday > 0
      ? Math.round((stats.correctToday / stats.totalToday) * 100)
      : 0;
    statsBar.innerHTML = `
      <span class="srs-stat" title="${t("srsLearned", settings.uiLang)}">📚 ${learned}</span>
      <span class="srs-stat" title="${t("srsRetention", settings.uiLang)}">🎯 ${retention}%</span>
      <span class="srs-stat" title="${t("srsStreak", settings.uiLang)}">🔥 ${stats.streak}${t("srsDays", settings.uiLang)}</span>
    `;
  }

  function updateProgress(): void {
    const total = queue.length;
    const done = currentIndex;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    progressBar.style.width = pct + "%";
    progressText.textContent = `${done} / ${total}`;
  }

  function showCard(vocab: VocabCard): void {
    viewState = "card";
    isFlipped = false;
    cardEl.style.display = "block";
    ratingBar.style.display = "none";
    emptyEl.style.display = "none";

    // Front
    const lang = settings.translationLang;
    frontEl.innerHTML = `
      <div class="srs-headword">${escHtml(vocab.h)}</div>
      <div class="srs-pos">${escHtml(vocab.pos)}</div>
      <div class="srs-freq">${t("srsFreq", settings.uiLang)}: ${(vocab.freq ?? 0).toLocaleString()}</div>
      <div class="srs-tap">${t("srsTapToReveal", settings.uiLang)}</div>
    `;
    frontEl.style.display = "block";

    // Back
    const meaning = lang === "es" && vocab.es ? vocab.es : (lang === "en" ? vocab.en : vocab.pt);
    let backHtml = `
      <div class="srs-headword">${escHtml(vocab.h)}</div>
      <div class="srs-meaning">${escHtml(meaning)}</div>
    `;
    if (vocab.grammar) {
      backHtml += `<div class="srs-grammar">${escHtml(vocab.grammar)}</div>`;
    }
    if (vocab.root) {
      backHtml += `<div class="srs-root">√ ${escHtml(vocab.root)}</div>`;
    }
    if (vocab.usage) {
      backHtml += `<div class="srs-usage">${escHtml(vocab.usage)}</div>`;
    }
    backEl.innerHTML = backHtml;
    backEl.style.display = "none";
  }

  // Callers flip only a card that is face-down: the click and keyboard handlers check
  // isFlipped, and a re-rendered card is always face-down.
  function flipCard(): void {
    isFlipped = true;
    frontEl.style.display = "none";
    backEl.style.display = "block";
    ratingBar.style.display = "flex";
  }

  function handleRating(quality: number): void {
    const vocab = queue[currentIndex];
    if (!vocab) return;

    const existing = srsState.get(vocab.id) ?? getDefaultCard(vocab.id);
    const updated = sm2(existing, quality);
    srsState.set(vocab.id, updated);
    saveSrsState(srsState);

    // Update stats
    stats.totalReviewed++;
    stats.totalToday++;
    if (quality >= 3) stats.correctToday++;
    stats.lastSessionDate = today;
    if (stats.totalToday === 1) stats.streak++;
    saveStats(stats);

    currentIndex++;
    updateStatsBar();
    updateProgress();

    if (currentIndex < queue.length) {
      showCard(queue[currentIndex]!);
    } else {
      showComplete();
    }
  }

  function showComplete(): void {
    viewState = "complete";
    cardEl.style.display = "none";
    ratingBar.style.display = "none";
    emptyEl.style.display = "block";
    emptyEl.innerHTML = `
      <div class="srs-complete-icon">✅</div>
      <div class="srs-complete-text">${t("srsComplete", settings.uiLang)}</div>
      <div class="srs-complete-stats">
        ${t("srsReviewedToday", settings.uiLang)}: ${stats.totalToday}<br/>
        ${t("srsRetention", settings.uiLang)}: ${stats.totalToday > 0 ? Math.round((stats.correctToday / stats.totalToday) * 100) : 0}%
      </div>
    `;
  }

  function showLoading(): void {
    viewState = "loading";
    cardEl.style.display = "block";
    frontEl.innerHTML = `<div class="srs-loading">${t("srsLoading", settings.uiLang)}</div>`;
    frontEl.style.display = "block";
    backEl.style.display = "none";
    ratingBar.style.display = "none";
  }

  // Click to flip
  cardEl.addEventListener("click", () => {
    if (!isFlipped) flipCard();
  });

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    // Only when the SRS reader overlay and vocab panel are visible
    const overlay = container.closest("#reader-srs") as HTMLElement | null;
    if (!overlay || overlay.style.display === "none" || container.style.display === "none") return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(target.tagName))
    ) {
      return;
    }
    if (currentIndex >= queue.length || !queue[currentIndex]) return;

    if (!isFlipped && (e.key === " " || e.key === "Enter")) {
      e.preventDefault();
      flipCard();
    } else if (isFlipped) {
      if (e.key === "1") handleRating(0);
      else if (e.key === "2") handleRating(3);
      else if (e.key === "3") handleRating(4);
      else if (e.key === "4") handleRating(5);
    }
  });

  window.addEventListener("languageChanged", () => {
    for (const item of ratingBtns) {
      item.btn.textContent = item.label();
    }
    updateStatsBar();
    if (viewState === "card" && currentIndex < queue.length && queue[currentIndex]) {
      const wasFlipped = isFlipped;
      showCard(queue[currentIndex]!);
      if (wasFlipped) flipCard();
    } else if (viewState === "complete") {
      showComplete();
    } else if (viewState === "nodata") {
      emptyEl.textContent = t("srsNoData", settings.uiLang);
    } else {
      showLoading(); // the only state left is "loading"
    }
  });

  // ── Start ──

  showLoading();
  void loadVocab().then((vocab) => {
    if (vocab.length === 0) {
      viewState = "nodata";
      emptyEl.style.display = "block";
      emptyEl.textContent = t("srsNoData", settings.uiLang);
      cardEl.style.display = "none";
      return;
    }

    queue = getDueCards(vocab, srsState, DAILY_LIMIT);
    currentIndex = 0;
    updateStatsBar();
    updateProgress();

    if (queue.length > 0) {
      showCard(queue[0]!);
    } else {
      showComplete();
    }
  });
}

function escHtml(s: string | undefined | null): string {
  if (!s) return "";
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
