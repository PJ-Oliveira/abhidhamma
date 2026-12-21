import { previewAnkiIntervals } from "../abhidhamma-srs/scheduler.js";
import { lookupPaliWordInOpenDictionary } from "../selection.js";
import type { AnkiRating } from "../abhidhamma-srs/types.js";
import type { AvataraLang } from "./types.js";
import { interlinearHtml, readingCopy, structureHtml, type StudyAids } from "./reading-view.js";
import { glossOf, nodePath, type WordGlossMap } from "./skeleton-engine.js";
import { buildAvataraChoice, type AvataraAnkiChoice } from "./anki-choice.js";
import { synonymsOf, type SynonymMap } from "./synonyms.js";
import {
  type AvataraAnkiCard,
  type AvataraAnkiHint,
  applyAvataraAnkiRating,
  buildAvataraAnkiQueue,
  cardStateOf,
  isDueInSession,
  summarizeChapter,
  summarizeDeck,
  type AvataraAnkiDeck,
  type AvataraAnkiState,
} from "./anki-engine.js";

export interface AnkiStrings {
  readonly title: string;
  readonly subtitle: string;
  readonly rule: string;
  readonly statTotal: string;
  readonly statMemorized: string;
  readonly statDue: string;
  readonly statNewLeft: string;
  readonly capNote: (cap: number) => string;
  readonly startDaily: string;
  readonly studyChapter: string;
  readonly chapterMetrics: (memorized: number, total: number) => string;
  readonly prologue: string;
  readonly chapterWord: string;
  readonly frontLabel: string;
  readonly backLabel: string;
  readonly hintsLabel: string;
  readonly reveal: string;
  readonly verseRef: (n: number, chapter: number, prologue: string) => string;
  readonly rate: Readonly<Record<AnkiRating, string>>;
  readonly progress: (i: number, total: number) => string;
  readonly exit: string;
  readonly doneTitle: string;
  readonly doneBody: (n: number) => string;
  readonly nothingToday: string;
  readonly loading: string;
  readonly failed: string;
  readonly backToChapters: string;
  readonly modeLabel: string;
  readonly modeCards: string;
  readonly modeChoice: string;
  readonly modeChoiceNote: string;
  readonly choicePrompt: string;
  readonly choiceRight: string;
  readonly choiceWrong: string;
  readonly nextCard: string;
}

export const ANKI_STRINGS: Readonly<Record<AvataraLang, AnkiStrings>> = {
  pt: {
    title: "Anki — Abhidhammāvatāra",
    subtitle: "Um cartão por verso: o Pāli na frente, a tradução no verso. Mesma lógica de repetição espaçada do Anki do Abhidhammatthasaṅgaha.",
    rule: "Ordem: capítulo por capítulo, do verso mais simples ao mais complexo (medido pelo número de palavras em Pāli).",
    statTotal: "Cartões",
    statMemorized: "Consolidados",
    statDue: "Para revisar agora",
    statNewLeft: "Novos disponíveis hoje",
    capNote: (cap) => `Limite de ${cap} cartões novos por dia, como no Anki padrão.`,
    startDaily: "Sessão do dia",
    studyChapter: "Estudar",
    chapterMetrics: (m, t) => `${m}/${t} consolidados`,
    prologue: "Prólogo",
    chapterWord: "Capítulo",
    frontLabel: "Pāli",
    backLabel: "Tradução",
    hintsLabel: "Palavras-chave",
    reveal: "Mostrar tradução",
    verseRef: (n, ch, pro) => `Verso ${n} · ${ch === 0 ? pro : `Capítulo ${ch}`}`,
    rate: { 1: "Errei", 2: "Difícil", 3: "Bom", 4: "Fácil" },
    progress: (i, t) => `${i} / ${t}`,
    exit: "Sair da sessão",
    doneTitle: "Sessão concluída",
    doneBody: (n) => `${n} cartões avaliados.`,
    nothingToday: "Nenhum cartão pendente agora. Os novos do dia já foram introduzidos; volte amanhã.",
    loading: "Carregando versos…",
    failed: "Não foi possível carregar os versos. Verifique a conexão e recarregue a página.",
    backToChapters: "Voltar aos capítulos",
    modeLabel: "Modo de estudo",
    modeCards: "Cartões",
    modeChoice: "Escolha (4 opções)",
    modeChoiceNote: "Escolha a tradução certa entre quatro. Acertar conta como Bom e errar como Errei, pelas mesmas regras do Anki.",
    choicePrompt: "Qual é a tradução certa deste verso?",
    choiceRight: "Acertou.",
    choiceWrong: "Errou. A tradução certa está marcada em verde.",
    nextCard: "Próximo",
  },
  en: {
    title: "Anki — Abhidhammāvatāra",
    subtitle: "One card per verse: the Pāli on the front, the translation on the back. The same spaced-repetition logic as the Abhidhammatthasaṅgaha Anki deck.",
    rule: "Order: chapter by chapter, from the simplest verse to the most complex (measured by the number of Pāli words).",
    statTotal: "Cards",
    statMemorized: "Consolidated",
    statDue: "Due for review now",
    statNewLeft: "New available today",
    capNote: (cap) => `Limit of ${cap} new cards per day, as in standard Anki.`,
    startDaily: "Today's session",
    studyChapter: "Study",
    chapterMetrics: (m, t) => `${m}/${t} consolidated`,
    prologue: "Prologue",
    chapterWord: "Chapter",
    frontLabel: "Pāli",
    backLabel: "Translation",
    hintsLabel: "Key words",
    reveal: "Show translation",
    verseRef: (n, ch, pro) => `Verse ${n} · ${ch === 0 ? pro : `Chapter ${ch}`}`,
    rate: { 1: "Again", 2: "Hard", 3: "Good", 4: "Easy" },
    progress: (i, t) => `${i} / ${t}`,
    exit: "Leave session",
    doneTitle: "Session complete",
    doneBody: (n) => `${n} cards reviewed.`,
    nothingToday: "No cards pending right now. Today's new cards have already been introduced; come back tomorrow.",
    loading: "Loading verses…",
    failed: "The verses could not be loaded. Check your connection and reload the page.",
    backToChapters: "Back to chapters",
    modeLabel: "Study mode",
    modeCards: "Cards",
    modeChoice: "Choice (4 options)",
    modeChoiceNote: "Pick the right translation out of four. A right answer counts as Good and a wrong one as Again, using the same Anki rules.",
    choicePrompt: "Which translation matches this verse?",
    choiceRight: "Correct.",
    choiceWrong: "Wrong. The correct translation is marked in green.",
    nextCard: "Next",
  },
  es: {
    title: "Anki — Abhidhammāvatāra",
    subtitle: "Una tarjeta por verso: el Pāli en el anverso, la traducción en el reverso. La misma lógica de repetición espaciada que el mazo Anki del Abhidhammatthasaṅgaha.",
    rule: "Orden: capítulo por capítulo, del verso más sencillo al más complejo (medido por el número de palabras en Pāli).",
    statTotal: "Tarjetas",
    statMemorized: "Consolidadas",
    statDue: "Para repasar ahora",
    statNewLeft: "Nuevas disponibles hoy",
    capNote: (cap) => `Límite de ${cap} tarjetas nuevas por día, como en Anki estándar.`,
    startDaily: "Sesión del día",
    studyChapter: "Estudiar",
    chapterMetrics: (m, t) => `${m}/${t} consolidadas`,
    prologue: "Prólogo",
    chapterWord: "Capítulo",
    frontLabel: "Pāli",
    backLabel: "Traducción",
    hintsLabel: "Palabras clave",
    reveal: "Mostrar traducción",
    verseRef: (n, ch, pro) => `Verso ${n} · ${ch === 0 ? pro : `Capítulo ${ch}`}`,
    rate: { 1: "Fallé", 2: "Difícil", 3: "Bien", 4: "Fácil" },
    progress: (i, t) => `${i} / ${t}`,
    exit: "Salir de la sesión",
    doneTitle: "Sesión completada",
    doneBody: (n) => `${n} tarjetas evaluadas.`,
    nothingToday: "No hay tarjetas pendientes ahora. Las nuevas del día ya se introdujeron; vuelve mañana.",
    loading: "Cargando versos…",
    failed: "No se pudieron cargar los versos. Revisa la conexión y recarga la página.",
    backToChapters: "Volver a los capítulos",
    modeLabel: "Modo de estudio",
    modeCards: "Tarjetas",
    modeChoice: "Elección (4 opciones)",
    modeChoiceNote: "Elige la traducción correcta entre cuatro. Acertar cuenta como Bien y fallar como Fallé, con las mismas reglas de Anki.",
    choicePrompt: "¿Cuál es la traducción correcta de este verso?",
    choiceRight: "Correcto.",
    choiceWrong: "Incorrecto. La traducción correcta está marcada en verde.",
    nextCard: "Siguiente",
  },
};

export interface AnkiChapterInfo {
  readonly pali: string;
  readonly title: string;
}

export interface AvataraAnkiViewData {
  readonly deck: AvataraAnkiDeck | null;
  readonly state: AvataraAnkiState;
  readonly lang: AvataraLang;
  readonly chapterInfo: ReadonlyMap<number, AnkiChapterInfo>;
  /** Key-word hints per verse number (optional: the cards work without them). */
  readonly hints?: ReadonlyMap<number, readonly AvataraAnkiHint[]> | undefined;
  readonly loadFailed: boolean;
  readonly nowMs?: number;
  /** Word-by-word meanings and verse skeleton (optional: the cards work without them). */
  readonly aids?: StudyAids | undefined;
  /** Two or three synonyms per word, shown on hover over each Pāli word (optional). */
  readonly synonyms?: SynonymMap | undefined;
}

/** Cards: reveal, then rate with the four Anki buttons. Choice: pick one of four translations; the answer sets the rating. */
export type AnkiMode = "cards" | "choice";

export interface AvataraAnkiViewCallbacks {
  readonly onUpdate: (next: AvataraAnkiState) => void;
}

interface Session {
  readonly mode: AnkiMode;
  readonly chapter: number | null;
  readonly ids: string[];
  index: number;
  revealed: boolean;
  reviewed: number;
  /** Options for the card on screen, kept for this card and language only. */
  choice: { readonly id: string; readonly lang: AvataraLang; readonly value: AvataraAnkiChoice } | null;
  /** Choice mode: the option picked for the card on screen, or null until the user picks. */
  picked: number | null;
}

// Same word shape as the reader's PALI_WORD_RE (src/reader.ts), so a word here is looked up the same way.
const PALI_WORD_SRC =
  "[A-Za-zāīūṃṁṅñṭḍṇḷĀĪŪṂṀṄÑṬḌṆḶçÇéáíóúüãõâêôÁÉÍÓÚÜÃÕÂÊÔ]+(?:[’'][A-Za-zāīūṃṁṅñṭḍṇḷĀĪŪṂṀṄÑṬḌṆḶçÇéáíóúüãõâêôÁÉÍÓÚÜÃÕÂÊÔ]+)*";

/**
 * Escapes one Pāli line, wrapping each word in a `.pali-word` span so it can be looked up on its own.
 * With word meanings loaded, each span carries its meaning in `data-gloss`, shown under the word on tap.
 */
function paliLineHtml(
  line: string,
  words?: WordGlossMap | null,
  lang?: AvataraLang,
  synonyms?: SynonymMap | null
): string {
  const re = new RegExp(PALI_WORD_SRC, "g");
  let html = "";
  let last = 0;
  for (const m of line.matchAll(re)) {
    const word = m[0];
    const at = m.index as number; // matchAll always sets the index
    html += esc(line.slice(last, at));
    const g = words && lang ? glossOf(words, word) : null;
    const gloss = g ? ` data-gloss="${esc(g.text[lang!])}"` : "";
    const alts = synonymsOf(synonyms, word);
    const tip = alts.length > 0 ? `<span class="pali-alts" aria-hidden="true">${esc(alts.join(" · "))}</span>` : "";
    html += `<span class="pali-word" data-word="${esc(word)}"${gloss} role="button" tabindex="0">${esc(word)}${tip}</span>`;
    last = at + word.length;
  }
  return html + esc(line.slice(last));
}

function esc(s: string | undefined | null): string {
  return (s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const RATINGS: readonly AnkiRating[] = [1, 2, 3, 4];

/**
 * Anki study surface for the Abhidhammāvatāra verses. Holds only the transient sitting
 * (which card is on screen); scheduling state lives in the parent via `onUpdate`.
 */

/** Shifts a word's meaning tip sideways when it would run off the screen (words at either edge of a line). */
function keepAltsOnScreen(word: HTMLElement): void {
  const tip = word.querySelector<HTMLElement>(".pali-alts");
  if (!tip) return;
  tip.style.setProperty("--tip-shift", "0px");
  const margin = 8;
  const rect = tip.getBoundingClientRect();
  const screen = document.documentElement.clientWidth;
  const shift = rect.left < margin ? margin - rect.left : rect.right > screen - margin ? screen - margin - rect.right : 0;
  tip.style.setProperty("--tip-shift", `${shift}px`);
}

export class AvataraAnkiView {
  private session: Session | null = null;
  private container: HTMLElement | null = null;
  private data: AvataraAnkiViewData | null = null;
  private callbacks: AvataraAnkiViewCallbacks | null = null;
  /** Which kind of sitting the next session starts in; chosen on the overview. */
  private mode: AnkiMode = "cards";

  public render(
    container: HTMLElement,
    data: AvataraAnkiViewData,
    callbacks: AvataraAnkiViewCallbacks
  ): void {
    this.container = container;
    this.data = data;
    this.callbacks = callbacks;
    const s = ANKI_STRINGS[data.lang];

    if (!data.deck) {
      container.innerHTML = `<section class="av-anki"><p class="av-anki-note">${esc(data.loadFailed ? s.failed : s.loading)}</p></section>`;
      return;
    }

    container.innerHTML = this.session ? this.sessionHtml(data, s) : this.overviewHtml(data, s);
    this.bind(container);
  }

  private nowOf(data: AvataraAnkiViewData): number {
    return data.nowMs ?? Date.now();
  }

  private overviewHtml(data: AvataraAnkiViewData, s: AnkiStrings): string {
    const deck = data.deck!;
    const now = this.nowOf(data);
    const total = summarizeDeck(deck, data.state, now);
    const todayAll = buildAvataraAnkiQueue(deck, data.state, now);
    const chapters = deck.chapters
      .map((ch) => {
        const sum = summarizeChapter(deck, data.state, ch, now);
        const info = data.chapterInfo.get(ch);
        const pct = sum.total === 0 ? 0 : Math.round((sum.memorized / sum.total) * 100);
        const heading = ch === 0 ? s.prologue : `${s.chapterWord} ${ch}`;
        return `
        <article class="av-chapter-card">
          <div class="av-chapter-head">
            <span class="av-chapter-pali">${esc(heading)}</span>
          </div>
          ${info ? `<div class="av-chapter-title">${esc(info.title)}</div>` : ""}
          ${info?.pali ? `<div class="av-chapter-focus"><em lang="pi">${esc(info.pali)}</em></div>` : ""}
          <div class="av-progress-bar" aria-hidden="true"><div class="av-progress-fill" style="width:${pct}%"></div></div>
          <div class="av-chapter-metrics">${esc(s.chapterMetrics(sum.memorized, sum.total))}${sum.dueNow > 0 ? ` · ${sum.dueNow} ↻` : ""}</div>
          <div class="av-chapter-actions">
            <button type="button" class="av-btn av-btn-primary" data-anki-start="${ch}">${esc(s.studyChapter)}</button>
          </div>
        </article>`;
      })
      .join("");

    return `
      <section class="av-anki" aria-labelledby="av-anki-title">
        <div class="av-anki-head">
          <h2 id="av-anki-title">${esc(s.title)}</h2>
          <p>${esc(s.subtitle)}</p>
          <p class="av-anki-rule">${esc(s.rule)}</p>
        </div>
        <div class="av-anki-stats">
          <div class="av-anki-stat"><span>${esc(s.statTotal)}</span><strong>${total.total}</strong></div>
          <div class="av-anki-stat"><span>${esc(s.statMemorized)}</span><strong>${total.memorized}</strong></div>
          <div class="av-anki-stat"><span>${esc(s.statDue)}</span><strong>${total.dueNow}</strong></div>
          <div class="av-anki-stat"><span>${esc(s.statNewLeft)}</span><strong>${Math.min(total.newLeft, data.state.config.newCardsPerDay)}</strong></div>
        </div>
        <p class="av-anki-note">${esc(s.capNote(data.state.config.newCardsPerDay))}</p>
        <div class="av-anki-modes" role="group" aria-label="${esc(s.modeLabel)}">
          <button type="button" class="av-btn ${this.mode === "cards" ? "av-btn-primary" : "av-btn-ghost"}" data-anki-mode="cards" aria-pressed="${this.mode === "cards"}">${esc(s.modeCards)}</button>
          <button type="button" class="av-btn ${this.mode === "choice" ? "av-btn-primary" : "av-btn-ghost"}" data-anki-mode="choice" aria-pressed="${this.mode === "choice"}">${esc(s.modeChoice)}</button>
        </div>
        ${this.mode === "choice" ? `<p class="av-anki-note">${esc(s.modeChoiceNote)}</p>` : ""}
        <div class="av-anki-actions">
          <button type="button" class="av-btn av-btn-accent av-btn-lg" data-anki-start="all"${todayAll.length === 0 ? " disabled" : ""}>
            🃏 ${esc(s.startDaily)} (${todayAll.length})
          </button>
        </div>
        <div class="av-chapter-grid">${chapters}</div>
      </section>`;
  }

  private sessionHtml(data: AvataraAnkiViewData, s: AnkiStrings): string {
    const session = this.session!;
    const deck = data.deck!;
    const exitBtn = `<button type="button" class="av-btn av-btn-ghost" data-anki-exit>${esc(s.exit)}</button>`;

    if (session.index >= session.ids.length) {
      return `
        <section class="av-anki av-anki-session">
          <div class="av-anki-card av-anki-done">
            <h2>${esc(s.doneTitle)}</h2>
            <p>${esc(s.doneBody(session.reviewed))}</p>
            <div class="av-anki-actions">${exitBtn}</div>
          </div>
        </section>`;
    }

    const id = session.ids[session.index]!;
    const card = deck.byId.get(id);
    if (!card) {
      this.session = null;
      return this.overviewHtml(data, s);
    }
    const now = this.nowOf(data);
    const hints = data.hints?.get(card.n) ?? [];
    const hintsHtml =
      hints.length === 0
        ? ""
        : `<div class="av-anki-hints" aria-label="${esc(s.hintsLabel)}">
            <div class="av-anki-hints-label">${esc(s.hintsLabel)}</div>
            <ul>${hints
              .map(
                (h) =>
                  `<li><span class="av-anki-hint-word" lang="pi">${esc(h.word)}</span> <span class="av-anki-hint-gloss">${esc(h.gloss[data.lang])}</span></li>`
              )
              .join("")}</ul>
          </div>`;
    const words = data.aids?.words ?? null;
    const sk = data.aids?.skeleton ?? null;
    const sv = sk?.verses.get(card.n);
    const rc = readingCopy(data.lang);
    // Front: where the verse sits and the arithmetic it encodes — a cue to its meaning, not the meaning itself.
    const cueHtml =
      sk && sv
        ? `<div class="av-anki-structure" data-anki-structure>
            <div class="av-anki-hints-label">${esc(rc.cue)}</div>
            <p class="av-anki-path">${nodePath(sk, sv.node).map((n) => esc(n.pali)).join(" › ")}</p>
            ${sv.cue ? `<p class="av-anki-cue" lang="pi">${esc(sv.cue)}</p>` : ""}
          </div>`
        : "";
    // The Pāli on top is the same in both modes; each word shows its meaning and its synonyms on hover.
    const frontHtml = `<div class="av-anki-pali" lang="pi">${card.lines
      .map((l) => paliLineHtml(l, words, data.lang, data.synonyms))
      .join("<br>")}</div>`;
    const bottom =
      session.mode === "choice"
        ? this.choiceBottomHtml(session, data, s, card, deck)
        : this.cardBottomHtml(session, data, s, card, id, now);

    return `
      <section class="av-anki av-anki-session">
        <div class="av-anki-top">
          <span>${esc(s.verseRef(card.n, card.chapter, s.prologue))}</span>
          <span aria-live="polite">${esc(s.progress(session.index + 1, session.ids.length))}</span>
          ${exitBtn}
        </div>
        <article class="av-anki-card">
          <div class="av-anki-label">${esc(s.frontLabel)}</div>
          ${frontHtml}
          ${hintsHtml}
          ${cueHtml}
          ${bottom}
        </article>
      </section>`;
  }

  /** Translation, reference and the word-by-word and skeleton aids for the verse. */
  private verseBackHtml(data: AvataraAnkiViewData, s: AnkiStrings, card: AvataraAnkiCard): string {
    const words = data.aids?.words ?? null;
    const sk = data.aids?.skeleton ?? null;
    const sv = sk?.verses.get(card.n);
    const rc = readingCopy(data.lang);
    const verseItem = { n: card.n, chapter: card.chapter, lines: card.lines, tr: card.tr };
    const backAids =
      words || (sk && sv)
        ? `<div class="av-anki-aids" data-anki-aids>
            <div class="av-anki-label">${esc(rc.afterTitle)}</div>
            <div class="av-rd-root is-interlinear"><div class="av-rd-verse">${interlinearHtml(verseItem, words, data.lang)}</div>
            ${structureHtml(verseItem, sk, data.lang, false)}</div>
          </div>`
        : "";
    return `
        <div class="av-anki-back">
          <div class="av-anki-label">${esc(s.backLabel)}</div>
          <p class="av-anki-translation">${esc(card.tr[data.lang])}</p>
          <div class="av-anki-ref">${esc(s.verseRef(card.n, card.chapter, s.prologue))}</div>
          ${backAids}
        </div>`;
  }

  /** Cards mode: reveal, then the four Anki ratings. */
  private cardBottomHtml(
    session: Session,
    data: AvataraAnkiViewData,
    s: AnkiStrings,
    card: AvataraAnkiCard,
    id: string,
    now: number
  ): string {
    if (!session.revealed) {
      return `<div class="av-anki-actions"><button type="button" class="av-btn av-btn-primary av-btn-lg" data-anki-reveal>${esc(s.reveal)}</button></div>`;
    }
    const intervals = previewAnkiIntervals(cardStateOf(data.state, id), data.lang, now, data.state.config);
    return `${this.verseBackHtml(data, s, card)}
        <div class="av-anki-ratings" role="group" aria-label="${esc(s.backLabel)}">
          ${RATINGS.map(
            (r) => `<button type="button" class="av-anki-rate av-anki-rate-${r}" data-anki-rate="${r}">
              <span>${esc(s.rate[r])}</span><small>${esc(intervals[r])}</small>
            </button>`
          ).join("")}
        </div>`;
  }

  /** Choice mode: four translations to pick from, then the result and the verse aids. */
  private choiceBottomHtml(
    session: Session,
    data: AvataraAnkiViewData,
    s: AnkiStrings,
    card: AvataraAnkiCard,
    deck: AvataraAnkiDeck
  ): string {
    const choice = this.choiceOf(session, card, deck, data.lang);
    if (session.picked === null) {
      return `<div class="av-anki-choice-prompt">${esc(s.choicePrompt)}</div>
        <div class="av-anki-choices" role="group" aria-label="${esc(s.choicePrompt)}">
          ${choice.options
            .map(
              (t, i) =>
                `<button type="button" class="av-anki-choice" data-anki-choice="${i}" data-anki-correct="${choice.correct}"><span class="av-anki-choice-letter">${String.fromCharCode(65 + i)}</span><span>${esc(t)}</span></button>`
            )
            .join("")}
        </div>`;
    }
    const right = session.picked === choice.correct;
    const options = choice.options
      .map((t, i) => {
        const cls = i === choice.correct ? " is-correct" : i === session.picked ? " is-wrong" : "";
        return `<button type="button" class="av-anki-choice${cls}" disabled><span class="av-anki-choice-letter">${String.fromCharCode(65 + i)}</span><span>${esc(t)}</span></button>`;
      })
      .join("");
    return `<div class="av-anki-choice-result ${right ? "is-right" : "is-wrong"}" role="status">${esc(right ? s.choiceRight : s.choiceWrong)}</div>
        <div class="av-anki-choices">${options}</div>
        ${this.verseBackHtml(data, s, card)}
        <div class="av-anki-actions"><button type="button" class="av-btn av-btn-primary av-btn-lg" data-anki-next>${esc(s.nextCard)}</button></div>`;
  }

  /** The four options for a card, computed once per card and language so the screen never reshuffles. */
  private choiceOf(session: Session, card: AvataraAnkiCard, deck: AvataraAnkiDeck, lang: AvataraLang): AvataraAnkiChoice {
    const cached = session.choice;
    if (cached && cached.id === card.id && cached.lang === lang) return cached.value;
    const value = buildAvataraChoice(deck, card, lang);
    session.choice = { id: card.id, lang, value };
    return value;
  }

  private bind(container: HTMLElement): void {
    container.querySelectorAll<HTMLButtonElement>("[data-anki-start]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const raw = btn.dataset.ankiStart;
        this.start(raw === "all" ? null : Number(raw));
      });
    });
    container.querySelectorAll<HTMLButtonElement>("[data-anki-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.mode = btn.dataset.ankiMode === "choice" ? "choice" : "cards";
        this.redraw();
      });
    });
    container.querySelector<HTMLButtonElement>("[data-anki-reveal]")?.addEventListener("click", () => {
      if (this.session) this.session.revealed = true;
      this.redraw();
    });
    container.querySelectorAll<HTMLButtonElement>("[data-anki-rate]").forEach((btn) => {
      btn.addEventListener("click", () => this.rate(Number(btn.dataset.ankiRate) as AnkiRating));
    });
    container.querySelectorAll<HTMLElement>(".av-anki-pali .pali-word").forEach((word) => {
      word.addEventListener("pointerenter", () => keepAltsOnScreen(word));
      word.addEventListener("focusin", () => keepAltsOnScreen(word));
    });
    container.querySelectorAll<HTMLButtonElement>("[data-anki-choice]").forEach((btn) => {
      btn.addEventListener("click", () => this.pick(Number(btn.dataset.ankiChoice), Number(btn.dataset.ankiCorrect)));
    });
    container.querySelector<HTMLButtonElement>("[data-anki-next]")?.addEventListener("click", () => this.next());
    container.querySelector<HTMLButtonElement>("[data-anki-exit]")?.addEventListener("click", () => {
      this.session = null;
      this.redraw();
    });
    container.querySelector<HTMLElement>(".av-anki-pali")?.addEventListener("click", (e) => {
      const word = (e.target as Element | null)?.closest<HTMLElement>(".pali-word");
      if (!word?.dataset.word) return;
      // Only a single word looks up the dictionary; a dragged multi-word selection is ignored.
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && sel.toString().trim() !== word.dataset.word) return;
      // Tapping shows the word's meaning under it; the dictionary opens only from its own button,
      // and a word only feeds it once open.
      if (word.dataset.gloss) word.classList.toggle("is-open");
      lookupPaliWordInOpenDictionary(word.dataset.word);
    });
    container.querySelector<HTMLElement>(".av-anki-pali")?.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const word = (e.target as Element | null)?.closest<HTMLElement>(".pali-word");
      if (!word?.dataset.word) return;
      if (word.dataset.gloss) {
        word.classList.toggle("is-open");
        e.preventDefault();
      }
      if (lookupPaliWordInOpenDictionary(word.dataset.word)) e.preventDefault();
    });
  }

  private start(chapter: number | null): void {
    if (!this.data?.deck) return;
    const ids = buildAvataraAnkiQueue(this.data.deck, this.data.state, this.nowOf(this.data), chapter);
    this.session = { mode: this.mode, chapter, ids, index: 0, revealed: false, reviewed: 0, choice: null, picked: null };
    this.redraw();
  }

  /** Applies one rating to the current card and keeps the sitting's bookkeeping; returns the new state. */
  private commit(rating: AnkiRating): AvataraAnkiState | null {
    const session = this.session;
    const data = this.data;
    if (!session || !data?.deck || !this.callbacks) return null;
    const id = session.ids[session.index];
    if (!id) return null;
    const now = this.nowOf(data);
    const next = applyAvataraAnkiRating(data.state, id, rating, now);
    const after = cardStateOf(next, id);
    // A learning card that comes due inside the learn-ahead window is shown again in this sitting.
    if ((after.phase === "learning" || after.phase === "relearning") && isDueInSession(after, now)) {
      session.ids.push(id);
    }
    session.reviewed++;
    this.data = { ...data, state: next };
    return next;
  }

  private rate(rating: AnkiRating): void {
    const next = this.commit(rating);
    const session = this.session;
    if (!next || !session) return;
    session.index++;
    session.revealed = false;
    this.callbacks?.onUpdate(next);
  }

  /** Choice mode: a right answer is rated Good, a wrong one Again. The card stays on screen to show the result. */
  private pick(option: number, correct: number): void {
    const session = this.session;
    if (!session || session.picked !== null) return;
    session.picked = option;
    const next = this.commit(option === correct ? 3 : 1);
    if (next) this.callbacks?.onUpdate(next);
  }

  private next(): void {
    const session = this.session;
    if (!session || session.picked === null) return;
    session.index++;
    session.picked = null;
    session.revealed = false;
    this.redraw();
  }

  private redraw(): void {
    if (this.container && this.data && this.callbacks) {
      this.render(this.container, this.data, this.callbacks);
    }
  }
}
