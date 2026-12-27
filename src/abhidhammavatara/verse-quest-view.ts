import { localDayString } from "./study-engine.js";
import {
  allTetradItems,
  applyTetradOutcome,
  buildTetradSession,
  countTetradMastered,
  evaluateTetradChoose,
  evaluateTetradType,
  tetradChoices,
  tetradKey,
  tetradKeyForText,
  tetradModeFor,
  tetradTile,
  translateTetradChoice,
  TETRAD_CHOOSE_LEVEL,
  TETRAD_LABELS,
  TETRAD_TYPE_LEVEL,
  type TetradItem,
} from "./tetrad-engine.js";
import type { AvataraLang } from "./types.js";
import {
  CHECKPOINTS,
  buildCheckpointSession,
  checkpointReadiness,
  meanSeconds,
  recordCheckpointResult,
  recordMetrics,
  sureErrorRate,
  type CheckpointDef,
  buildBossSession,
  buildDailySession,
  buildExercise,
  chapterStatus,
  currentStreak,
  evaluateCloze2,
  clozeConfusionTarget,
  evaluateMeaning,
  evaluateTypedExercise,
  isBossUnlocked,
  isDue,
  masteredCount,
  playerLevel,
  recordBossResult,
  recordVerseAnswer,
  typedConfusionTarget,
  verseWords,
  wordsOf,
  type Cloze2Exercise,
  type ExerciseResult,
  type MeaningExercise,
  type SessionItem,
  type TypedExercise,
  type VerseExercise,
} from "./verse-quest-engine.js";
import type { ConfidenceLevel, VerseItem, VerseQuestProgress } from "./verse-quest-types.js";
import {
  chapterTreeHtml,
  interlinearHtml,
  loadInterlinearPref,
  readingCopy,
  structureHtml,
  verseCardHtml,
  wireReading,
  type StudyAids,
} from "./reading-view.js";

export interface VerseQuestCallbacks {
  readonly onUpdate: (next: VerseQuestProgress) => void;
}

export interface VerseQuestRenderOptions {
  readonly bank: readonly VerseItem[] | null;
  readonly loadFailed: boolean;
  /** Short chapter labels (chapter number → "1. Cittaniddesa"). */
  readonly chapterLabels: Readonly<Record<number, string>>;
  readonly now?: number;
  /** Word-by-word meanings and the verse skeleton for the reading mode; null parts while loading. */
  readonly aids?: StudyAids;
}

interface Copy {
  readonly title: string;
  readonly loading: string;
  readonly failed: string;
  readonly level: string;
  readonly xp: string;
  readonly streak: string;
  readonly days: string;
  readonly goal: string;
  readonly mastered: string;
  readonly accuracy: string;
  readonly today: string;
  readonly todayHelp: (due: number, fresh: number) => string;
  readonly nothingToday: string;
  readonly start: string;
  readonly chapters: string;
  readonly train: string;
  readonly boss: string;
  readonly bossLocked: string;
  readonly bossWon: string;
  readonly badges: string;
  readonly noBadges: string;
  readonly step: (i: number, n: number) => string;
  readonly ex: Readonly<Record<1 | 2 | 3 | 4 | 5, string>>;
  readonly exHelp: Readonly<Record<1 | 2 | 3 | 4 | 5, string>>;
  readonly check: string;
  readonly clear: string;
  readonly giveUp: string;
  readonly next: string;
  readonly finish: string;
  readonly right: string;
  readonly almost: string;
  readonly wrong: string;
  readonly answerWas: string;
  readonly meaning: string;
  readonly yourAnswer: string;
  readonly accentsNote: string;
  readonly back: string;
  readonly summaryTitle: string;
  readonly bossVictory: string;
  readonly bossDefeat: string;
  readonly verse: string;
  readonly chapter: string;
  readonly firstWord: string;
  readonly xpGain: (n: number) => string;
  readonly combo: (n: number) => string;
  readonly levelUp: (n: number) => string;
  readonly goalMet: string;
  readonly newBadge: string;
  readonly sessionStats: (right: number, total: number) => string;
  readonly badgeNames: Readonly<Record<string, string>>;
  readonly chapterBadge: (c: string) => string;
  readonly prologue: string;
  readonly stars: (n: number) => string;
}

const BADGE_EMOJI: Readonly<Record<string, string>> = {
  first_verse: "🌱", mastered_10: "📿", mastered_100: "📚", mastered_500: "🏛️", mastered_all: "👑",
  streak_7: "🔥", streak_30: "🌋", streak_100: "☀️", combo_10: "⚡", boss_first: "🛡️", boss_all: "🏆",
};

const COPY: Readonly<Record<AvataraLang, Copy>> = {
  pt: {
    title: "Missão dos Versos", loading: "Carregando os 1.416 versos…", failed: "Não foi possível carregar os versos. Verifique a conexão e recarregue.",
    level: "Nível", xp: "XP", streak: "Sequência", days: "dias", goal: "Meta de hoje", mastered: "Dominados", accuracy: "Precisão",
    today: "Treino de hoje", todayHelp: (d, f) => `${d} revisão(ões) vencida(s) + ${f} verso(s) novo(s)`, nothingToday: "Nada vencido e a meta de novos versos já foi cumprida. Volte amanhã ou treine um capítulo.",
    start: "Começar", chapters: "Mapa dos capítulos", train: "Treinar", boss: "Chefe do capítulo", bossLocked: "Chefe bloqueado: leve metade dos versos ao exercício 3.", bossWon: "Chefe derrotado",
    badges: "Conquistas", noBadges: "Nenhuma conquista ainda — o primeiro verso já rende uma.",
    step: (i, n) => `Questão ${i} de ${n}`,
    ex: { 1: "1 · Compreender", 2: "2 · Lacunas", 3: "3 · Metade", 4: "4 · Pāda", 5: "5 · Verso inteiro" },
    exHelp: {
      1: "Leia o verso em Pāli e escolha o significado correto.",
      2: "Toque nas palavras certas, na ordem das lacunas.",
      3: "Complete as palavras que faltam (acentos não são obrigatórios).",
      4: "Dada a primeira linha, escreva o restante do verso.",
      5: "Só a primeira palavra é dada. Escreva o verso inteiro de memória.",
    },
    check: "Verificar", clear: "Limpar", giveUp: "Não sei", next: "Continuar", finish: "Ver resultado",
    right: "Correto!", almost: "Quase — revise as palavras destacadas.", wrong: "Ainda não.", answerWas: "Verso correto", meaning: "Significado", yourAnswer: "Sua resposta",
    accentsNote: "Aceito sem acentos; da próxima vez tente com os diacríticos (ā ī ū ṃ ṇ ṭ ḍ ḷ ñ ṅ).",
    back: "Voltar ao mapa", summaryTitle: "Resultado da sessão", bossVictory: "Vitória! Chefe derrotado.", bossDefeat: "O chefe resistiu. Revise e tente de novo (80% para vencer).",
    verse: "Verso", chapter: "Capítulo", firstWord: "Primeira palavra",
    xpGain: (n) => `+${n} XP`, combo: (n) => `Combo ×${n}`, levelUp: (n) => `Subiu para o nível ${n}!`, goalMet: "Meta diária cumprida! +50 XP", newBadge: "Nova conquista",
    sessionStats: (r, t) => `${r} de ${t} corretas`,
    badgeNames: {
      first_verse: "Primeiro verso", mastered_10: "10 versos dominados", mastered_100: "100 versos dominados", mastered_500: "500 versos dominados", mastered_all: "Todos os versos dominados",
      streak_7: "7 dias seguidos", streak_30: "30 dias seguidos", streak_100: "100 dias seguidos", combo_10: "Combo de 10", boss_first: "Primeiro chefe", boss_all: "Todos os chefes",
    },
    chapterBadge: (c) => `Capítulo dominado: ${c}`, prologue: "Prólogo", stars: (n) => `${n} de 3 estrelas`,
  },
  en: {
    title: "Verse Quest", loading: "Loading the 1,416 verses…", failed: "The verses could not be loaded. Check your connection and reload.",
    level: "Level", xp: "XP", streak: "Streak", days: "days", goal: "Today's goal", mastered: "Mastered", accuracy: "Accuracy",
    today: "Today's training", todayHelp: (d, f) => `${d} due review(s) + ${f} new verse(s)`, nothingToday: "Nothing due and today's new-verse goal is done. Come back tomorrow or train a chapter.",
    start: "Start", chapters: "Chapter map", train: "Train", boss: "Chapter boss", bossLocked: "Boss locked: bring half the verses to exercise 3.", bossWon: "Boss defeated",
    badges: "Achievements", noBadges: "No achievements yet — your first verse earns one.",
    step: (i, n) => `Question ${i} of ${n}`,
    ex: { 1: "1 · Understand", 2: "2 · Gaps", 3: "3 · Half", 4: "4 · Pāda", 5: "5 · Full verse" },
    exHelp: {
      1: "Read the Pāli verse and choose the right meaning.",
      2: "Tap the right words, in the order of the gaps.",
      3: "Fill in the missing words (diacritics are optional).",
      4: "Given the first line, write the rest of the verse.",
      5: "Only the first word is given. Write the whole verse from memory.",
    },
    check: "Check", clear: "Clear", giveUp: "I don't know", next: "Continue", finish: "See result",
    right: "Correct!", almost: "Almost — review the highlighted words.", wrong: "Not yet.", answerWas: "Correct verse", meaning: "Meaning", yourAnswer: "Your answer",
    accentsNote: "Accepted without diacritics; next time try with them (ā ī ū ṃ ṇ ṭ ḍ ḷ ñ ṅ).",
    back: "Back to the map", summaryTitle: "Session result", bossVictory: "Victory! Boss defeated.", bossDefeat: "The boss held. Review and try again (80% to win).",
    verse: "Verse", chapter: "Chapter", firstWord: "First word",
    xpGain: (n) => `+${n} XP`, combo: (n) => `Combo ×${n}`, levelUp: (n) => `Level ${n} reached!`, goalMet: "Daily goal done! +50 XP", newBadge: "New achievement",
    sessionStats: (r, t) => `${r} of ${t} correct`,
    badgeNames: {
      first_verse: "First verse", mastered_10: "10 verses mastered", mastered_100: "100 verses mastered", mastered_500: "500 verses mastered", mastered_all: "Every verse mastered",
      streak_7: "7-day streak", streak_30: "30-day streak", streak_100: "100-day streak", combo_10: "Combo of 10", boss_first: "First boss", boss_all: "Every boss",
    },
    chapterBadge: (c) => `Chapter mastered: ${c}`, prologue: "Prologue", stars: (n) => `${n} of 3 stars`,
  },
  es: {
    title: "Misión de los Versos", loading: "Cargando los 1.416 versos…", failed: "No se pudieron cargar los versos. Revisa la conexión y recarga.",
    level: "Nivel", xp: "XP", streak: "Racha", days: "días", goal: "Meta de hoy", mastered: "Dominados", accuracy: "Precisión",
    today: "Entrenamiento de hoy", todayHelp: (d, f) => `${d} repaso(s) vencido(s) + ${f} verso(s) nuevo(s)`, nothingToday: "Nada vencido y la meta de versos nuevos ya está cumplida. Vuelve mañana o entrena un capítulo.",
    start: "Empezar", chapters: "Mapa de capítulos", train: "Entrenar", boss: "Jefe del capítulo", bossLocked: "Jefe bloqueado: lleva la mitad de los versos al ejercicio 3.", bossWon: "Jefe derrotado",
    badges: "Logros", noBadges: "Aún no hay logros: tu primer verso consigue uno.",
    step: (i, n) => `Pregunta ${i} de ${n}`,
    ex: { 1: "1 · Comprender", 2: "2 · Huecos", 3: "3 · Mitad", 4: "4 · Pāda", 5: "5 · Verso completo" },
    exHelp: {
      1: "Lee el verso en Pāli y elige el significado correcto.",
      2: "Toca las palabras correctas, en el orden de los huecos.",
      3: "Completa las palabras que faltan (los diacríticos son opcionales).",
      4: "Dada la primera línea, escribe el resto del verso.",
      5: "Solo se da la primera palabra. Escribe el verso entero de memoria.",
    },
    check: "Comprobar", clear: "Borrar", giveUp: "No lo sé", next: "Continuar", finish: "Ver resultado",
    right: "¡Correcto!", almost: "Casi: revisa las palabras resaltadas.", wrong: "Todavía no.", answerWas: "Verso correcto", meaning: "Significado", yourAnswer: "Tu respuesta",
    accentsNote: "Aceptado sin diacríticos; la próxima vez inténtalo con ellos (ā ī ū ṃ ṇ ṭ ḍ ḷ ñ ṅ).",
    back: "Volver al mapa", summaryTitle: "Resultado de la sesión", bossVictory: "¡Victoria! Jefe derrotado.", bossDefeat: "El jefe resistió. Repasa e inténtalo de nuevo (80% para ganar).",
    verse: "Verso", chapter: "Capítulo", firstWord: "Primera palabra",
    xpGain: (n) => `+${n} XP`, combo: (n) => `Combo ×${n}`, levelUp: (n) => `¡Nivel ${n} alcanzado!`, goalMet: "¡Meta diaria cumplida! +50 XP", newBadge: "Nuevo logro",
    sessionStats: (r, t) => `${r} de ${t} correctas`,
    badgeNames: {
      first_verse: "Primer verso", mastered_10: "10 versos dominados", mastered_100: "100 versos dominados", mastered_500: "500 versos dominados", mastered_all: "Todos los versos dominados",
      streak_7: "Racha de 7 días", streak_30: "Racha de 30 días", streak_100: "Racha de 100 días", combo_10: "Combo de 10", boss_first: "Primer jefe", boss_all: "Todos los jefes",
    },
    chapterBadge: (c) => `Capítulo dominado: ${c}`, prologue: "Prólogo", stars: (n) => `${n} de 3 estrellas`,
  },
};

interface ExtraCopy {
  readonly confidence: string;
  readonly sure: string;
  readonly unsure: string;
  readonly guess: string;
  readonly sureWrong: string;
  readonly calibration: string;
  readonly sureErrors: (wrong: number, total: number) => string;
  readonly fluency: (ex: string, s: string) => string;
  readonly fluencyNone: string;
  readonly tetradTitle: string;
  readonly tetradHelp: string;
  readonly tetradDue: (n: number) => string;
  readonly tetradStart: string;
  readonly tetradMastered: (n: number, total: number) => string;
  readonly tetradPrompt: (name: string, code: string, criterion: string) => string;
  readonly tetradTypeHelp: string;
  readonly tetradChooseHelp: string;
  readonly tetradAnswer: (label: string, attr: string) => string;
  readonly tetradSummary: (r: number, t: number) => string;
  readonly tetradNothing: string;
  readonly tetradShort: string;
  readonly leave: string;
  readonly checkpointsTitle: string;
  readonly checkpointHelp: string;
  readonly checkpointReady: (reached: number, total: number) => string;
  readonly checkpointLocked: (reached: number, total: number) => string;
  readonly checkpointStart: string;
  readonly checkpointPassed: (score: number) => string;
  readonly checkpointFailed: (score: number) => string;
  readonly checkpointName: Readonly<Record<"A" | "B", string>>;
  readonly typeTerm: string;
  readonly ctrlCheck: string;
}

const EXTRA: Readonly<Record<AvataraLang, ExtraCopy>> = {
  pt: {
    confidence: "Quão certo você está?", sure: "Tenho certeza", unsure: "Não tenho certeza", guess: "Estou chutando",
    sureWrong: "Você tinha certeza e errou: é um ponto de hipercorreção. Este item volta em breve.",
    calibration: "Calibração", sureErrors: (w, t) => (t === 0 ? "Ainda sem respostas com certeza." : `Erros com certeza: ${w} de ${t}`),
    fluency: (ex, s) => `Tempo médio — ${ex}: ${s} s`, fluencyNone: "Tempo médio: ainda sem respostas",
    tetradTitle: "Quatro critérios (170 realidades)", tetradHelp: "Cada realidade tem quatro critérios: característica, função, manifestação e causa próxima. Escolha ou digite o termo de cada um.",
    tetradDue: (n) => `${n} para revisar`, tetradStart: "Treinar 10 itens", tetradMastered: (n, t) => `${n} de ${t} dominados`,
    tetradPrompt: (name, code, crit) => `${name} (${code}) — ${crit}`,
    tetradTypeHelp: "Digite o termo em Pāli deste critério (acentos são opcionais; a grafia precisa estar certa).",
    tetradChooseHelp: "Escolha o significado do critério para esta realidade.",
    tetradAnswer: (label, attr) => `Termo: ${label}. ${attr}`, tetradSummary: (r, t) => `${r} de ${t} corretos`,
    tetradNothing: "Nada para treinar agora. Volte amanhã.", tetradShort: "quatro critérios", leave: "Sair do treino",
    checkpointsTitle: "Checkpoints", checkpointHelp: "Os testes do plano: A (capítulos 1–13) na semana 13 e B (todo o tratado) na semana 22. Passa com 90% de acerto.",
    checkpointReady: (r, t) => `Liberado: ${r} de ${t} versos no exercício 3 ou acima`,
    checkpointLocked: (r, t) => `Bloqueado: ${r} de ${t} versos (precisa de 90% no exercício 3)`,
    checkpointStart: "Fazer o checkpoint", checkpointPassed: (s) => `Checkpoint aprovado (${Math.round(s * 100)}%)`, checkpointFailed: (s) => `Checkpoint não atingido (${Math.round(s * 100)}%). Revise e tente de novo.`,
    checkpointName: { A: "A · Capítulos 1–13", B: "B · Tratado completo" },
    typeTerm: "Digite", ctrlCheck: "Verificar",
  },
  en: {
    confidence: "How sure are you?", sure: "I'm sure", unsure: "Not sure", guess: "Guessing",
    sureWrong: "You were sure and wrong: a hypercorrection point. This item comes back soon.",
    calibration: "Calibration", sureErrors: (w, t) => (t === 0 ? "No 'sure' answers yet." : `Wrong while sure: ${w} of ${t}`),
    fluency: (ex, s) => `Mean time — ${ex}: ${s} s`, fluencyNone: "Mean time: no answers yet",
    tetradTitle: "Four criteria (170 realities)", tetradHelp: "Each reality has four criteria: characteristic, function, manifestation and proximate cause. Choose or type each criterion's term.",
    tetradDue: (n) => `${n} due`, tetradStart: "Train 10 items", tetradMastered: (n, t) => `${n} of ${t} mastered`,
    tetradPrompt: (name, code, crit) => `${name} (${code}) — ${crit}`,
    tetradTypeHelp: "Type the Pāli term for this criterion (diacritics optional; the spelling must be right).",
    tetradChooseHelp: "Choose the meaning of this criterion for this reality.",
    tetradAnswer: (label, attr) => `Term: ${label}. ${attr}`, tetradSummary: (r, t) => `${r} of ${t} correct`,
    tetradNothing: "Nothing to train right now. Come back tomorrow.", tetradShort: "four criteria", leave: "Leave session",
    checkpointsTitle: "Checkpoints", checkpointHelp: "The plan's tests: A (chapters 1–13) at week 13 and B (the whole treatise) at week 22. Pass at 90%.",
    checkpointReady: (r, t) => `Open: ${r} of ${t} verses at exercise 3 or above`,
    checkpointLocked: (r, t) => `Locked: ${r} of ${t} verses (90% at exercise 3 needed)`,
    checkpointStart: "Take the checkpoint", checkpointPassed: (s) => `Checkpoint passed (${Math.round(s * 100)}%)`, checkpointFailed: (s) => `Checkpoint not reached (${Math.round(s * 100)}%). Review and try again.`,
    checkpointName: { A: "A · Chapters 1–13", B: "B · Whole treatise" },
    typeTerm: "Type", ctrlCheck: "Check",
  },
  es: {
    confidence: "¿Qué tan seguro estás?", sure: "Estoy seguro", unsure: "No estoy seguro", guess: "Estoy adivinando",
    sureWrong: "Estabas seguro y fallaste: es un punto de hipercorrección. Este ítem vuelve pronto.",
    calibration: "Calibración", sureErrors: (w, t) => (t === 0 ? "Aún sin respuestas seguras." : `Errores con seguridad: ${w} de ${t}`),
    fluency: (ex, s) => `Tiempo medio — ${ex}: ${s} s`, fluencyNone: "Tiempo medio: aún sin respuestas",
    tetradTitle: "Cuatro criterios (170 realidades)", tetradHelp: "Cada realidad tiene cuatro criterios: característica, función, manifestación y causa próxima. Elige o escribe el término de cada uno.",
    tetradDue: (n) => `${n} para repasar`, tetradStart: "Entrenar 10 ítems", tetradMastered: (n, t) => `${n} de ${t} dominados`,
    tetradPrompt: (name, code, crit) => `${name} (${code}) — ${crit}`,
    tetradTypeHelp: "Escribe el término en Pāli de este criterio (los diacríticos son opcionales; la grafía debe ser correcta).",
    tetradChooseHelp: "Elige el significado del criterio para esta realidad.",
    tetradAnswer: (label, attr) => `Término: ${label}. ${attr}`, tetradSummary: (r, t) => `${r} de ${t} correctas`,
    tetradNothing: "Nada que entrenar ahora. Vuelve mañana.", tetradShort: "cuatro criterios", leave: "Salir del entrenamiento",
    checkpointsTitle: "Checkpoints", checkpointHelp: "Las pruebas del plan: A (capítulos 1–13) en la semana 13 y B (todo el tratado) en la semana 22. Se aprueba con 90%.",
    checkpointReady: (r, t) => `Disponible: ${r} de ${t} versos en el ejercicio 3 o superior`,
    checkpointLocked: (r, t) => `Bloqueado: ${r} de ${t} versos (se necesita 90% en el ejercicio 3)`,
    checkpointStart: "Hacer el checkpoint", checkpointPassed: (s) => `Checkpoint aprobado (${Math.round(s * 100)}%)`, checkpointFailed: (s) => `Checkpoint no alcanzado (${Math.round(s * 100)}%). Repasa e inténtalo de nuevo.`,
    checkpointName: { A: "A · Capítulos 1–13", B: "B · Tratado completo" },
    typeTerm: "Escribe", ctrlCheck: "Comprobar",
  },
};

function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

type Phase = "home" | "play" | "summary" | "tetrad" | "tetrad-summary" | "read";

interface Answered {
  readonly result: ExerciseResult;
  readonly xpGained: number;
  readonly typed: string;
  /** What was written in each gap of exercise 3, kept on screen after the answer. */
  readonly blanks: readonly string[];
  readonly accentsOnly: boolean;
  readonly confidence: ConfidenceLevel;
}

/** Four-criteria items already learned that are due for review now. */
function tetradsDue(p: VerseQuestProgress, now: number): number {
  return allTetradItems().filter((it) => isDue(p.tetrads[tetradKey(it.tileId, it.side)], now)).length;
}

export class AvataraVerseQuestView {
  private phase: Phase = "home";
  private session: readonly SessionItem[] = [];
  private index = 0;
  private bossChapter: number | null = null;
  private combo = 0;
  private sessionXp = 0;
  private sessionRight = 0;
  private sessionBadges: string[] = [];
  private levelUps: number[] = [];
  private goalMetNow = false;
  private bossWon: boolean | null = null;
  private exercise: VerseExercise | null = null;
  private chosen: string[] = [];
  private chosenMeaning: number | null = null;
  private answered: Answered | null = null;
  private confidence: ConfidenceLevel = "unsure";
  private startedAt = 0;
  private checkpoint: CheckpointDef | null = null;
  private checkpointResult: { passed: boolean; score: number } | null = null;
  private tetradItems: TetradItem[] = [];
  private tetradIndex = 0;
  private tetradChoices: string[] = [];
  private tetradAnswer: { result: ExerciseResult; chosenText: string | null; typed: string } | null = null;
  private tetradRight = 0;
  private tetradMode: "choose" | "type" = "choose";
  private tetradLang: AvataraLang = "pt";
  private tetradStartedAt = 0;

  private progress!: VerseQuestProgress;
  private bank: readonly VerseItem[] = [];
  private lang: AvataraLang = "pt";
  private labels: Readonly<Record<number, string>> = {};
  private callbacks!: VerseQuestCallbacks;
  private host!: HTMLElement;
  private now: number | undefined;
  private aids: StudyAids = { words: null, skeleton: null };
  private readChapter = 1;
  /** Set by a step of the learner (start, answer, next); a plain redraw never moves the focus. */
  private moveFocus = false;

  private nowMs(): number {
    return this.now ?? Date.now();
  }

  public render(
    container: HTMLElement,
    progress: VerseQuestProgress,
    lang: AvataraLang,
    callbacks: VerseQuestCallbacks,
    options: VerseQuestRenderOptions
  ): void {
    const c = COPY[lang];
    this.host = container;
    this.progress = progress;
    this.lang = lang;
    this.callbacks = callbacks;
    this.labels = options.chapterLabels;
    this.now = options.now;
    if (options.aids) this.aids = options.aids;
    if (!options.bank) {
      container.innerHTML = `<div class="av-vq"><h2>${esc(c.title)}</h2><p class="av-vq-msg" role="status">${esc(options.loadFailed ? c.failed : c.loading)}</p></div>`;
      return;
    }
    this.bank = options.bank;
    this.draw();
  }

  /** Focuses the first of the given targets that exists, only right after a step of the learner. */
  private focusStep(...selectors: readonly string[]): void {
    if (!this.moveFocus) return;
    this.moveFocus = false;
    for (const sel of selectors) {
      const el = this.host.querySelector<HTMLElement>(sel);
      if (el) {
        el.focus();
        return;
      }
    }
  }

  /** Short message next to the button that was pressed; a new one replaces the last. */
  private notice(near: Element, text: string): void {
    this.host.querySelectorAll("[data-vq-notice]").forEach((el) => el.remove());
    near.insertAdjacentHTML("beforeend", `<p class="av-vq-msg" role="status" data-vq-notice>${esc(text)}</p>`);
  }

  private goHome(): void {
    this.phase = "home";
    this.moveFocus = true;
    this.drawHome();
  }

  private badgeHtml(id: string): string {
    const c = COPY[this.lang];
    const m = /^chapter_(\d+)$/.exec(id);
    const label = m ? c.chapterBadge(this.chapterName(Number(m[1]))) : (c.badgeNames[id] ?? id);
    return `<li class="av-vq-badge" title="${esc(label)}"><span aria-hidden="true">${m ? "🎖️" : (BADGE_EMOJI[id] ?? "🏅")}</span> ${esc(label)}</li>`;
  }

  private chapterName(ch: number): string {
    return this.labels[ch] ?? (ch === 0 ? COPY[this.lang].prologue : `${ch}`);
  }

  private verseOf(n: number): VerseItem {
    return this.bank.find((v) => v.n === n)!;
  }

  /**
   * New study aids arrived (they load after the verses). Redraws only screens that show them and hold no
   * typed answer: home and reading. A running exercise picks them up on its next draw.
   */
  public setAids(aids: StudyAids): void {
    this.aids = aids;
    if (!this.host || this.bank.length === 0) return;
    if (this.phase === "read") this.drawRead(true);
  }

  private draw(): void {
    if (this.phase === "read") this.drawRead(true);
    else if (this.phase === "home") this.drawHome();
    else if (this.phase === "play") this.drawPlay();
    else if (this.phase === "tetrad") this.drawTetrad();
    else if (this.phase === "tetrad-summary") this.drawTetradSummary();
    else this.drawSummary();
  }

  // ── Home ──────────────────────────────────────────────────────────────────

  private drawHome(): void {
    const c = COPY[this.lang];
    const p = this.progress;
    const now = this.nowMs();
    const lv = playerLevel(p.xp);
    const planned = buildDailySession(this.bank, p, now, { size: 20 });
    const dueCount = planned.filter((s) => isDue(p.verses[String(s.verseN)], now)).length;
    const freshCount = planned.length - dueCount;
    const practiced = p.daily.day === localDayString(now) ? p.daily.practiced : 0;
    const goalPct = Math.min(100, Math.round((practiced / p.goal) * 100));
    const accuracy = p.totalAnswers === 0 ? "—" : `${Math.round((100 * p.totalCorrect) / p.totalAnswers)}%`;
    const chapters = [...new Set(this.bank.map((v) => v.chapter))].sort((a, b) => a - b);
    const cards = chapters
      .map((ch) => {
        const s = chapterStatus(this.bank, p, ch);
        const unlocked = isBossUnlocked(this.bank, p, ch);
        const won = p.bossWins.includes(ch);
        const pct = Math.round((100 * s.mastered) / s.total);
        return `
          <li class="av-vq-chapter" data-vq-chapter-card="${ch}">
            <strong class="av-vq-chname">${esc(this.chapterName(ch))}</strong>
            <span class="av-vq-stars" role="img" aria-label="${esc(c.stars(s.stars))}">${"★".repeat(s.stars)}${"☆".repeat(3 - s.stars)}</span>
            <span class="av-vq-chmeta">${s.mastered}/${s.total} ${esc(c.mastered.toLowerCase())}</span>
            <span class="av-vq-bar" aria-hidden="true"><span style="width:${pct}%"></span></span>
            <span class="av-vq-chactions">
              <button type="button" class="av-btn av-btn-ghost" data-vq-read="${ch}">📖 ${esc(readingCopy(this.lang).read)}</button>
              <button type="button" class="av-btn av-btn-ghost" data-vq-train="${ch}">${esc(c.train)}</button>
              <button type="button" class="av-btn av-btn-ghost" data-vq-boss="${ch}"${unlocked ? "" : " disabled"} title="${esc(unlocked ? c.boss : c.bossLocked)}">${won ? "🏆 " : "🛡️ "}${esc(c.boss)}</button>
            </span>
          </li>`;
      })
      .join("");
    const earned = p.badges.map((id) => this.badgeHtml(id)).join("");
    this.host.innerHTML = `
      <div class="av-vq">
        <header class="av-vq-head">
          <h2 tabindex="-1" data-vq-heading>${esc(c.title)}</h2>
          <div class="av-vq-stats">
            <span class="av-badge">${esc(c.level)} <strong data-vq-level>${lv.level}</strong></span>
            <span class="av-badge">${esc(c.xp)}: <strong data-vq-xp>${p.xp}</strong></span>
            <span class="av-badge">🔥 ${esc(c.streak)}: <strong data-vq-streak>${currentStreak(p, now)}</strong> ${esc(c.days)}</span>
            <span class="av-badge">${esc(c.mastered)}: <strong data-vq-mastered>${masteredCount(p)}</strong>/${this.bank.length}</span>
            <span class="av-badge">${esc(c.accuracy)}: <strong>${accuracy}</strong></span>
          </div>
          <div class="av-vq-xpbar" role="progressbar" aria-label="${esc(c.xp)}" aria-valuemin="0" aria-valuemax="${lv.intoLevel + lv.toNext}" aria-valuenow="${lv.intoLevel}"><span style="width:${Math.round((100 * lv.intoLevel) / (lv.intoLevel + lv.toNext))}%"></span></div>
        </header>
        <section class="av-vq-today">
          <div>
            <h3>${esc(c.today)}</h3>
            <p>${esc(planned.length === 0 ? c.nothingToday : c.todayHelp(dueCount, freshCount))}</p>
            <div class="av-vq-goal" role="progressbar" aria-label="${esc(c.goal)}" aria-valuemin="0" aria-valuemax="${p.goal}" aria-valuenow="${Math.min(practiced, p.goal)}"><span style="width:${goalPct}%"></span></div>
            <small>${esc(c.goal)}: ${Math.min(practiced, p.goal)}/${p.goal}</small>
          </div>
          <button type="button" class="av-btn av-btn-primary" data-vq-start${planned.length === 0 ? " disabled" : ""}>${esc(c.start)}</button>
        </section>
        <section>
          <h3>${esc(c.chapters)}</h3>
          <ul class="av-vq-chapters">${cards}</ul>
        </section>
        ${this.homeExtrasHtml()}
        <section>
          <h3>${esc(c.badges)}</h3>
          ${earned ? `<ul class="av-vq-badges">${earned}</ul>` : `<p class="av-vq-msg">${esc(c.noBadges)}</p>`}
        </section>
      </div>`;
    this.host.querySelector("[data-vq-start]")?.addEventListener("click", () => {
      this.startSession(planned);
    });
    const tetradBtn = this.host.querySelector<HTMLButtonElement>("[data-vq-tetrad]")!;
    tetradBtn.addEventListener("click", () => this.startTetrad(tetradBtn));
    this.host.querySelectorAll<HTMLButtonElement>("[data-vq-checkpoint]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cp = CHECKPOINTS.find((x) => x.id === btn.dataset.vqCheckpoint)!;
        const items = buildCheckpointSession(this.bank, this.progress, cp, Math.random);
        this.startSession(items, { checkpoint: cp });
      });
    });
    this.host.querySelectorAll<HTMLButtonElement>("[data-vq-read]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.readChapter = Number(btn.dataset.vqRead);
        this.phase = "read";
        this.moveFocus = true;
        this.drawRead(false);
      });
    });
    this.host.querySelectorAll<HTMLButtonElement>("[data-vq-train]").forEach((btn) => {
      btn.addEventListener("click", () => this.trainChapter(Number(btn.dataset.vqTrain), btn.closest("li")!));
    });
    this.host.querySelectorAll<HTMLButtonElement>("[data-vq-boss]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ch = Number(btn.dataset.vqBoss);
        this.startSession(buildBossSession(this.bank, this.progress, ch), { boss: ch });
      });
    });
    this.focusStep("[data-vq-heading]");
  }

  /** Trains one chapter, or says next to the button that nothing in it is due. */
  private trainChapter(ch: number, near: Element): void {
    const items = buildDailySession(this.bank, this.progress, this.nowMs(), { size: 20, chapter: ch, newLimit: 20 });
    if (items.length === 0) this.notice(near, EXTRA[this.lang].tetradNothing);
    else this.startSession(items);
  }

  private homeExtrasHtml(): string {
    const x = EXTRA[this.lang];
    const p = this.progress;
    const now = this.nowMs();
    const err = sureErrorRate(p);
    const sureTotal = p.calibration.sure.n;
    const sureWrong = sureTotal - p.calibration.sure.correct;
    const timing = ["1", "2", "3", "4", "5", "tetrad"]
      .map((k) => {
        const sec = meanSeconds(p, k);
        return sec === null ? null : x.fluency(k === "tetrad" ? x.tetradShort : k, sec.toFixed(1));
      })
      .filter((t): t is string => t !== null);
    const checkpoints = CHECKPOINTS.map((cp) => {
      const r = checkpointReadiness(this.bank, p, cp);
      const saved = p.checkpoints[cp.id];
      const label = x.checkpointName[cp.id];
      const status = saved ? (saved.passed ? "✓ " + x.checkpointPassed(saved.score) : "✕ " + x.checkpointFailed(saved.score)) : r.ready ? x.checkpointReady(r.reached, r.total) : x.checkpointLocked(r.reached, r.total);
      return `<li class="av-vq-chapter"><strong>${esc(label)}</strong><span class="av-vq-chmeta">${esc(status)}</span><span class="av-vq-chactions"><button type="button" class="av-btn av-btn-ghost" data-vq-checkpoint="${cp.id}"${r.ready ? "" : " disabled"}>${esc(x.checkpointStart)}</button></span></li>`;
    }).join("");
    const tetradDue = tetradsDue(p, now);
    return `
        <section class="av-vq-today">
          <div>
            <h3>${esc(x.tetradTitle)}</h3>
            <p>${esc(x.tetradHelp)}</p>
            <small>${esc(x.tetradMastered(countTetradMastered(p), allTetradItems().length))} · ${esc(x.tetradDue(tetradDue))}</small>
          </div>
          <button type="button" class="av-btn av-btn-ghost" data-vq-tetrad>${esc(x.tetradStart)}</button>
        </section>
        <section>
          <h3>${esc(x.checkpointsTitle)}</h3>
          <p class="av-vq-msg">${esc(x.checkpointHelp)}</p>
          <ul class="av-vq-chapters">${checkpoints}</ul>
        </section>
        <section>
          <h3>${esc(x.calibration)}</h3>
          <p class="av-vq-msg">${esc(x.sureErrors(sureWrong, sureTotal))}${err === null ? "" : ` · ${Math.round(err * 100)}%`}</p>
          <p class="av-vq-msg">${esc(timing.length ? timing.join(" · ") : x.fluencyNone)}</p>
        </section>`;
  }

  // ── Four criteria (tetrads) ──────────────────────────────────────────────

  private startTetrad(button: Element): void {
    const items = buildTetradSession(this.progress, this.nowMs(), 10);
    if (items.length === 0) {
      this.notice(button.closest("section")!, EXTRA[this.lang].tetradNothing);
      return;
    }
    this.tetradItems = items;
    this.tetradIndex = 0;
    this.tetradRight = 0;
    this.phase = "tetrad";
    this.moveFocus = true;
    this.loadTetrad();
    this.draw();
  }

  private loadTetrad(): void {
    const item = this.tetradItems[this.tetradIndex]!;
    // Fixed when the question is drawn: a right choice moves the item to typed recall, but only next time.
    this.tetradMode = tetradModeFor(this.progress.tetrads[item.key]);
    this.tetradLang = this.lang;
    this.tetradChoices = this.tetradMode === "choose" ? tetradChoices(item, this.lang) : [];
    this.tetradAnswer = null;
    this.confidence = "unsure";
    this.tetradStartedAt = Date.now();
  }

  private tetradPromptText(item: TetradItem): string {
    const tile = tetradTile(item);
    return EXTRA[this.lang].tetradPrompt(tile.paliName, tile.code, TETRAD_LABELS[item.side][this.lang]);
  }

  private drawTetrad(): void {
    const x = EXTRA[this.lang];
    const item = this.tetradItems[this.tetradIndex]!;
    const mode = this.tetradMode;
    if (this.tetradLang !== this.lang) {
      const from = this.tetradLang;
      const translate = (text: string): string => translateTetradChoice(item, text, from, this.lang);
      this.tetradChoices = this.tetradChoices.map(translate);
      if (this.tetradAnswer?.chosenText) {
        this.tetradAnswer = { ...this.tetradAnswer, chosenText: translate(this.tetradAnswer.chosenText) };
      }
      this.tetradLang = this.lang;
    }
    const done = this.tetradAnswer !== null;
    const tile = tetradTile(item);
    const choices = this.tetradChoices
      .map((text, i) => {
        const cls = done ? (text === tile.edges[item.side].attribute[this.lang] ? " is-right" : text === this.tetradAnswer!.chosenText ? " is-wrong" : "") : "";
        return `<li><button type="button" class="av-vq-opt${cls}" data-tt-choice="${i}"${done ? " disabled" : ""}>${esc(text)}</button></li>`;
      })
      .join("");
    const body =
      mode === "choose"
        ? `<ul class="av-vq-options">${choices}</ul>`
        : `<input class="av-vq-blank av-vq-term" data-tt-input aria-label="${esc(x.typeTerm)}" autocomplete="off" autocapitalize="off" spellcheck="false" size="24"${done ? " disabled" : ""} value="${esc(this.tetradAnswer?.typed ?? "")}" />`;
    const feedback = done
      ? `<div class="av-synth-feedback ${this.tetradAnswer!.result.passed ? "is-valid" : "is-invalid"}" role="status" aria-live="polite" data-tt-feedback><strong>${this.tetradAnswer!.result.passed ? "✦ " : "✕ "}${esc(this.tetradAnswer!.result.passed ? COPY[this.lang].right : COPY[this.lang].wrong)}</strong><p>${esc(x.tetradAnswer(tile.edges[item.side].paliLabel, tile.edges[item.side].attribute[this.lang]))}</p></div>`
      : "";
    this.host.innerHTML = `
      <div class="av-vq av-vq-play" tabindex="-1">
        <header class="av-vq-head">
          <div class="av-vq-stats">
            ${this.leaveHtml()}
            <span class="av-badge">${esc(COPY[this.lang].step(this.tetradIndex + 1, this.tetradItems.length))}</span>
            <span class="av-badge">${esc(x.tetradTitle)}</span>
          </div>
          <div class="av-vq-goal" aria-hidden="true"><span style="width:${Math.round((100 * this.tetradIndex) / this.tetradItems.length)}%"></span></div>
        </header>
        <p class="av-vq-help">${esc(mode === "choose" ? x.tetradChooseHelp : x.tetradTypeHelp)}</p>
        <div class="av-vq-verse"><strong lang="pi">${esc(this.tetradPromptText(item))}</strong></div>
        ${body}
        ${done ? "" : this.confidenceHtml(x)}
        <div class="av-vq-actions">
          ${done ? `<button type="button" class="av-btn av-btn-primary" data-tt-next>${esc(this.tetradIndex === this.tetradItems.length - 1 ? COPY[this.lang].finish : COPY[this.lang].next)}</button>` : mode === "type" ? `<button type="button" class="av-btn av-btn-primary" data-tt-check>${esc(x.ctrlCheck)}</button>` : ""}
        </div>
        ${feedback}
      </div>`;
    this.wireConfidence(this.host);
    this.wireLeave();
    this.host.querySelectorAll<HTMLButtonElement>("[data-tt-choice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const text = this.tetradChoices[Number(btn.dataset.ttChoice)]!;
        this.submitTetrad(evaluateTetradChoose(item, this.lang, text), text, "", TETRAD_CHOOSE_LEVEL);
      });
    });
    this.host.querySelector<HTMLButtonElement>("[data-tt-check]")?.addEventListener("click", () => {
      const typed = this.host.querySelector<HTMLInputElement>("[data-tt-input]")!.value;
      this.submitTetrad(evaluateTetradType(item, typed), null, typed, TETRAD_TYPE_LEVEL);
    });
    this.host.querySelector<HTMLButtonElement>("[data-tt-next]")?.addEventListener("click", () => {
      this.moveFocus = true;
      if (this.tetradIndex < this.tetradItems.length - 1) {
        this.tetradIndex++;
        this.loadTetrad();
        this.drawTetrad();
      } else {
        this.phase = "tetrad-summary";
        this.drawTetradSummary();
      }
    });
    this.host.querySelector<HTMLInputElement>("[data-tt-input]")?.addEventListener("keydown", (ev) => {
      if (ev.key !== "Enter") return;
      ev.preventDefault();
      this.host.querySelector<HTMLButtonElement>("[data-tt-check]")?.click();
    });
    this.focusStep("[data-tt-next]", "[data-tt-input]", ".av-vq-play");
  }

  private submitTetrad(result: ExerciseResult, chosenText: string | null, typed: string, level: number): void {
    const item = this.tetradItems[this.tetradIndex]!;
    const meta = { confidence: this.confidence, ms: Date.now() - this.tetradStartedAt };
    const confusedWith = chosenText === null ? undefined : tetradKeyForText(item, this.lang, chosenText);
    this.progress = recordMetrics(
      applyTetradOutcome(this.progress, item, level, result, this.nowMs(), confusedWith),
      "tetrad",
      meta,
      result.passed
    );
    if (result.passed) this.tetradRight++;
    this.tetradAnswer = { result, chosenText, typed };
    this.callbacks.onUpdate(this.progress);
    this.moveFocus = true;
    this.drawTetrad();
  }

  private drawTetradSummary(): void {
    const x = EXTRA[this.lang];
    this.host.innerHTML = `
      <div class="av-vq av-vq-summary">
        <h2 tabindex="-1" data-vq-heading>${esc(x.tetradTitle)}</h2>
        <ul class="av-vq-summary-list"><li data-tt-summary>${esc(x.tetradSummary(this.tetradRight, this.tetradItems.length))}</li></ul>
        <button type="button" class="av-btn av-btn-primary" data-vq-home>${esc(COPY[this.lang].back)}</button>
      </div>`;
    this.host.querySelector("[data-vq-home]")?.addEventListener("click", () => this.goHome());
    this.focusStep("[data-vq-heading]");
  }

  // ── Session flow ──────────────────────────────────────────────────────────

  private leaveHtml(): string {
    return `<button type="button" class="av-btn av-btn-ghost" data-vq-leave>← ${esc(EXTRA[this.lang].leave)}</button>`;
  }

  /** Leaves a session half way: answers already given stay saved, but a boss or checkpoint gets no result. */
  private wireLeave(): void {
    this.host.querySelector("[data-vq-leave]")!.addEventListener("click", () => this.goHome());
  }

  private startSession(
    items: readonly SessionItem[],
    kind: { readonly boss?: number; readonly checkpoint?: CheckpointDef } = {}
  ): void {
    if (items.length === 0) return;
    this.session = items;
    this.index = 0;
    this.bossChapter = kind.boss ?? null;
    this.checkpoint = kind.checkpoint ?? null;
    this.combo = 0;
    this.sessionXp = 0;
    this.sessionRight = 0;
    this.sessionBadges = [];
    this.levelUps = [];
    this.goalMetNow = false;
    this.bossWon = null;
    this.checkpointResult = null;
    this.phase = "play";
    this.moveFocus = true;
    this.loadExercise();
    this.draw();
  }

  private loadExercise(): void {
    const item = this.session[this.index]!;
    this.exercise = buildExercise(this.bank, item.verseN, item.level);
    this.chosen = [];
    this.chosenMeaning = null;
    this.answered = null;
    this.confidence = "unsure";
    this.startedAt = Date.now();
  }

  private pali(verse: VerseItem): string {
    return verse.lines.map((l) => `<span class="av-vq-line" lang="pi">${esc(l)}</span>`).join("");
  }

  private promptHtml(): string {
    const c = COPY[this.lang];
    const ex = this.exercise!;
    const verse = this.verseOf(ex.verseN);
    const words = verseWords(verse);
    const done = this.answered !== null;
    if (ex.level === 1) {
      const opts = ex.optionVerseNs
        .map((n) => {
          const right = n === ex.verseN;
          const cls = done ? (right ? " is-right" : n === this.chosenMeaning ? " is-wrong" : "") : "";
          return `<li><button type="button" class="av-vq-opt${cls}" data-vq-meaning="${n}"${done ? " disabled" : ""}>${esc(this.verseOf(n).tr[this.lang])}</button></li>`;
        })
        .join("");
      return `<div class="av-vq-verse">${this.pali(verse)}</div><ul class="av-vq-options">${opts}</ul>`;
    }
    // render the verse line by line with gaps for the hidden words
    let flat = 0;
    const hidden = new Set<number>(ex.level === 2 ? ex.hidden : []);
    const shown = ex.level === 3 || ex.level === 4 || ex.level === 5 ? new Set<number>(ex.shown) : null;
    const lines = verse.lines
      .map((line) => {
        const rawTokens = line.split(/\s+/).filter((t) => wordsOf(t).length > 0);
        const parts = wordsOf(line).map((w, k) => {
          const i = flat++;
          const shownText = rawTokens[k]!; // keep the original punctuation on words that are displayed
          if (ex.level === 2) {
            if (!hidden.has(i)) return esc(shownText);
            const slot = ex.hidden.indexOf(i);
            return `<span class="av-vq-gap" data-vq-gap="${slot}">${esc(this.chosen[slot] ?? "____")}</span>`;
          }
          if (ex.level === 3) {
            if (shown!.has(i)) return esc(shownText);
            const status = this.answered?.result.diffs?.[ex.hidden.indexOf(i)]?.status;
            const written = this.answered?.blanks[ex.hidden.indexOf(i)] ?? "";
            return `<input class="av-vq-blank${status ? ` is-${status}` : ""}" data-vq-blank="${i}" aria-label="${esc(c.ex[3])} ${i + 1}" autocomplete="off" autocapitalize="off" spellcheck="false" size="${Math.max(4, w.length)}"${done ? " disabled" : ""} value="${esc(written)}" />`;
          }
          return shown!.has(i) ? esc(shownText) : null;
        });
        if (ex.level === 4 || ex.level === 5) {
          const visible = parts.filter((x): x is string => x !== null);
          return visible.length === parts.length ? `<span class="av-vq-line" lang="pi">${visible.join(" ")}</span>` : "";
        }
        return `<span class="av-vq-line" lang="pi">${parts.join(" ")}</span>`;
      })
      .join("");
    if (ex.level === 2) {
      const opts = ex.optionWords
        .map((w) => `<li><button type="button" class="av-vq-chip" data-vq-opt="${esc(w)}" lang="pi"${done || this.chosen.includes(w) ? " disabled" : ""}>${esc(w)}</button></li>`)
        .join("");
      return `<div class="av-vq-verse">${lines}</div><ul class="av-vq-chips">${opts}</ul>`;
    }
    if (ex.level === 3) return `<div class="av-vq-verse">${lines}</div>`;
    const head =
      ex.level === 5
        ? `<p class="av-vq-cue">${esc(c.verse)} ${verse.n} · ${esc(c.chapter)}: ${esc(this.chapterName(verse.chapter))} · ${esc(c.firstWord)}: <strong lang="pi">${esc(words[0]!)}</strong></p>`
        : `<div class="av-vq-verse">${lines}</div>`;
    return `${head}<textarea class="av-vq-typed" data-vq-typed rows="3" aria-label="${esc(c.ex[ex.level])}" autocomplete="off" autocapitalize="off" spellcheck="false"${done ? " disabled" : ""}>${esc(this.answered?.typed ?? "")}</textarea>`;
  }

  private feedbackHtml(): string {
    if (!this.answered) return "";
    const c = COPY[this.lang];
    const a = this.answered;
    const verse = this.verseOf(this.exercise!.verseN);
    const headline = a.result.passed ? c.right : a.result.accuracy >= 0.7 ? c.almost : c.wrong;
    const diff = a.result.diffs
      ? `<p class="av-vq-diff" aria-label="${esc(c.yourAnswer)}">${a.result.diffs
          .map((d) => `<span class="av-vq-w is-${d.status}" lang="pi">${esc(d.status === "missing" ? "…" : d.got)}</span>`)
          .join(" ")}</p>`
      : "";
    return `
      <div class="av-synth-feedback ${a.result.passed ? "is-valid" : "is-invalid"}" role="status" aria-live="polite" data-vq-feedback>
        <strong>${a.result.passed ? "✦ " : "✕ "}${esc(headline)}</strong>
        ${a.xpGained > 0 ? `<span class="av-vq-xp">${esc(c.xpGain(a.xpGained))}</span>` : ""}
        ${this.combo >= 2 && a.result.passed ? `<span class="av-vq-combo">${esc(c.combo(this.combo))}</span>` : ""}
        ${diff}
        ${a.accentsOnly ? `<p class="av-vq-note">${esc(c.accentsNote)}</p>` : ""}
        ${!a.result.passed && a.confidence === "sure" ? `<p class="av-vq-note is-warn">${esc(EXTRA[this.lang].sureWrong)}</p>` : ""}
        <p class="av-vq-answer"><em>${esc(c.answerWas)} (${esc(c.verse)} ${verse.n}):</em></p>
        <div class="av-vq-verse is-answer">${this.pali(verse)}</div>
        <p class="av-vq-meaning"><em>${esc(c.meaning)}:</em> ${esc(verse.tr[this.lang])}</p>
        ${this.afterAnswerAidsHtml(verse)}
      </div>`;
  }

  /** After an answer: the verse word by word and its place in the skeleton, folded so it doesn't crowd. */
  private afterAnswerAidsHtml(verse: VerseItem): string {
    if (!this.aids.words && !this.aids.skeleton) return "";
    const r = readingCopy(this.lang);
    return `
      <details class="av-rd-after" data-vq-aids>
        <summary>${esc(r.afterTitle)}</summary>
        <div class="av-rd-root is-interlinear">
          <div class="av-rd-verse">${interlinearHtml(verse, this.aids.words, this.lang)}</div>
          ${structureHtml(verse, this.aids.skeleton, this.lang, false)}
        </div>
      </details>`;
  }

  // ── Read & understand ────────────────────────────────────────────────────

  private drawRead(keepScroll: boolean): void {
    const r = readingCopy(this.lang);
    const c = COPY[this.lang];
    const ch = this.readChapter;
    const verses = this.bank.filter((v) => v.chapter === ch);
    const understood = (n: number) => (this.progress.verses[String(n)]?.level ?? 0) >= 1;
    const interlinear = loadInterlinearPref();
    // Redrawing replaces the page; remember where each scrolling ancestor was so new data doesn't jump the reader.
    const scrolled: [Element, number][] = [];
    if (keepScroll) {
      for (let el: Element | null = this.host; el; el = el.parentElement) {
        if (el.scrollTop > 0) scrolled.push([el, el.scrollTop]);
      }
    }
    const cards = verses.map((v) => verseCardHtml(v, this.aids, this.lang, understood(v.n), false)).join("");
    this.host.innerHTML = `
      <div class="av-vq av-rd-root${interlinear ? " is-interlinear" : ""}" data-vq-reading="${ch}">
        <header class="av-vq-head">
          <h2 tabindex="-1" data-vq-heading>${esc(r.readTitle(this.chapterName(ch)))}</h2>
          <p class="av-vq-help">${esc(r.readHelp)}</p>
          <div class="av-rd-toolbar">
            <button type="button" class="av-btn av-btn-ghost" data-vq-back>← ${esc(c.back)}</button>
            <button type="button" class="av-btn av-btn-ghost" data-rd-interlinear aria-pressed="${interlinear}">${esc(r.interlinear)}</button>
            <button type="button" class="av-btn av-btn-ghost" data-rd-alltr aria-pressed="false">${esc(r.translations)}</button>
          </div>
          ${this.aids.words || this.aids.skeleton ? "" : `<p class="av-vq-msg" role="status">${esc(r.loadingAids)}</p>`}
        </header>
        ${chapterTreeHtml(this.aids.skeleton, ch, this.lang, understood)}
        <div class="av-rd-list">${cards}</div>
        <div class="av-vq-actions"><button type="button" class="av-btn av-btn-primary" data-vq-read-train="${ch}">${esc(c.train)}</button></div>
      </div>`;
    const root = this.host.querySelector<HTMLElement>(".av-rd-root")!;
    wireReading(root);
    this.host.querySelector("[data-vq-back]")?.addEventListener("click", () => this.goHome());
    const train = this.host.querySelector("[data-vq-read-train]")!;
    train.addEventListener("click", () => this.trainChapter(ch, train.parentElement!));
    for (const [el, top] of scrolled) el.scrollTop = top;
    this.focusStep("[data-vq-heading]");
  }

  private drawPlay(): void {
    const c = COPY[this.lang];
    const ex = this.exercise!;
    const last = this.index === this.session.length - 1;
    const done = this.answered !== null;
    const verse = this.verseOf(ex.verseN);
    this.host.innerHTML = `
      <div class="av-vq av-vq-play" tabindex="-1">
        <header class="av-vq-head">
          <div class="av-vq-stats">
            ${this.leaveHtml()}
            <span class="av-badge" data-vq-step>${esc(c.step(this.index + 1, this.session.length))}</span>
            <span class="av-badge">${esc(c.ex[ex.level])}</span>
            <span class="av-badge" data-vq-verse="${verse.n}">${esc(c.verse)} ${verse.n} · ${esc(this.chapterName(verse.chapter))}</span>
            ${this.bossChapter !== null ? `<span class="av-badge">🛡️ ${esc(c.boss)}</span>` : ""}
            <span class="av-badge">${esc(c.xp)}: <strong data-vq-session-xp>${this.sessionXp}</strong></span>
            <span class="av-badge" data-vq-combo>${esc(c.combo(this.combo))}</span>
          </div>
          <div class="av-vq-goal" aria-hidden="true"><span style="width:${Math.round((100 * this.index) / this.session.length)}%"></span></div>
        </header>
        <p class="av-vq-help">${esc(c.exHelp[ex.level])}</p>
        ${this.promptHtml()}
        ${done ? "" : this.confidenceHtml(EXTRA[this.lang])}
        <div class="av-vq-actions">
          ${
            done
              ? `<button type="button" class="av-btn av-btn-primary" data-vq-next>${esc(last ? c.finish : c.next)}</button>`
              : `${ex.level === 1 ? "" : `<button type="button" class="av-btn av-btn-primary" data-vq-check>${esc(c.check)}</button>`}${ex.level === 2 ? `<button type="button" class="av-btn av-btn-ghost" data-vq-clear>${esc(c.clear)}</button>` : ""}<button type="button" class="av-btn av-btn-ghost" data-vq-giveup>${esc(c.giveUp)}</button>`
          }
        </div>
        ${this.feedbackHtml()}
      </div>`;
    this.wirePlay();
  }

  private confidenceHtml(x: ExtraCopy): string {
    const opt = (k: ConfidenceLevel, label: string) =>
      `<button type="button" class="av-btn av-btn-ghost av-vq-conf" data-vq-conf="${k}" aria-pressed="${this.confidence === k}">${esc(label)}</button>`;
    return `<div class="av-vq-confidence" role="group" aria-label="${esc(x.confidence)}"><span class="av-vq-confidence-label">${esc(x.confidence)}</span>${opt("sure", x.sure)}${opt("unsure", x.unsure)}${opt("guess", x.guess)}</div>`;
  }

  /** Toggles the confidence buttons in place: a re-render would erase text the learner is typing. */
  private wireConfidence(root: ParentNode): void {
    root.querySelectorAll<HTMLButtonElement>("[data-vq-conf]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.confidence = btn.dataset.vqConf as ConfidenceLevel;
        root.querySelectorAll<HTMLButtonElement>("[data-vq-conf]").forEach((b) => {
          b.setAttribute("aria-pressed", String(b === btn));
        });
      });
    });
  }

  private wirePlay(): void {
    const ex = this.exercise!;
    this.wireConfidence(this.host);
    this.wireLeave();
    const q = <T extends Element>(s: string) => this.host.querySelector<T>(s);
    this.host.querySelectorAll<HTMLButtonElement>("[data-vq-meaning]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const n = Number(btn.dataset.vqMeaning);
        this.chosenMeaning = n;
        this.submit(evaluateMeaning(ex as MeaningExercise, n), "", n);
      });
    });
    this.host.querySelectorAll<HTMLButtonElement>("[data-vq-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (this.chosen.length >= (ex as Cloze2Exercise).hidden.length) return;
        this.chosen.push(btn.dataset.vqOpt!);
        this.drawPlay();
        const full = this.chosen.length === (ex as Cloze2Exercise).hidden.length;
        this.host.querySelector<HTMLButtonElement>(full ? "[data-vq-check]" : "[data-vq-opt]:enabled")?.focus();
      });
    });
    q("[data-vq-clear]")?.addEventListener("click", () => {
      this.chosen = [];
      this.drawPlay();
    });
    q("[data-vq-check]")?.addEventListener("click", () => {
      if (ex.level === 2) {
        this.submit(evaluateCloze2(this.bank, ex, this.chosen), "", clozeConfusionTarget(this.bank, ex, this.chosen));
        return;
      }
      const blanks = [...this.host.querySelectorAll<HTMLInputElement>("[data-vq-blank]")].map((i) => i.value);
      const typed = ex.level === 3 ? blanks.join(" ") : q<HTMLTextAreaElement>("[data-vq-typed]")!.value;
      this.submit(evaluateTypedExercise(this.bank, ex as TypedExercise, typed), typed, typedConfusionTarget(this.bank, ex.verseN, typed), blanks);
    });
    this.host.querySelectorAll<HTMLInputElement>("[data-vq-blank]").forEach((inp) => {
      inp.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          q<HTMLButtonElement>("[data-vq-check]")?.click();
        }
      });
    });
    q("[data-vq-giveup]")?.addEventListener("click", () => {
      this.submit({ passed: false, accuracy: 0, exact: false }, "");
    });
    q("[data-vq-next]")?.addEventListener("click", () => this.advance());
    this.focusStep("[data-vq-next]", "[data-vq-blank]", "[data-vq-typed]", ".av-vq-play");
  }

  private submit(result: ExerciseResult, typed: string, confusedWith?: number, blanks: readonly string[] = []): void {
    const item = this.session[this.index]!;
    const meta = {
      confidence: this.confidence,
      ms: Date.now() - this.startedAt,
      ...(confusedWith !== undefined ? { confusedWith } : {}),
    };
    const out = recordVerseAnswer(this.bank, this.progress, item.verseN, item.level, result, this.combo, this.nowMs(), meta);
    this.progress = out.progress;
    this.combo = out.newCombo;
    this.sessionXp += out.xpGained;
    if (result.passed) this.sessionRight++;
    this.sessionBadges.push(...out.newBadges);
    if (out.leveledUp) this.levelUps.push(playerLevel(out.progress.xp).level);
    this.goalMetNow = this.goalMetNow || out.goalJustMet;
    // Only when every word is there and at least one differs just in its diacritics.
    const accentsOnly =
      !!result.diffs &&
      result.diffs.every((d) => d.status === "exact" || d.status === "tolerant") &&
      result.diffs.some((d) => d.status === "tolerant");
    this.answered = { result, xpGained: out.xpGained, typed, blanks, accentsOnly, confidence: this.confidence };
    this.callbacks.onUpdate(this.progress);
    this.moveFocus = true;
    this.drawPlay();
  }

  private advance(): void {
    this.moveFocus = true;
    if (this.index < this.session.length - 1) {
      this.index++;
      this.loadExercise();
      this.drawPlay();
      return;
    }
    if (this.bossChapter !== null) {
      const res = recordBossResult(this.bank, this.progress, this.bossChapter, this.sessionRight, this.session.length);
      this.sessionXp += res.progress.xp - this.progress.xp;
      const level = playerLevel(res.progress.xp).level;
      if (level > playerLevel(this.progress.xp).level) this.levelUps.push(level);
      this.progress = res.progress;
      this.bossWon = res.won;
      this.sessionBadges.push(...res.newBadges);
      this.callbacks.onUpdate(this.progress);
    }
    if (this.checkpoint !== null) {
      const res = recordCheckpointResult(this.progress, this.checkpoint, this.sessionRight, this.session.length, this.nowMs());
      this.progress = res.progress;
      this.checkpointResult = { passed: res.result.passed, score: res.result.score };
      this.callbacks.onUpdate(this.progress);
      this.checkpoint = null;
    }
    this.phase = "summary";
    this.drawSummary();
  }

  private drawSummary(): void {
    const c = COPY[this.lang];
    const badges = this.sessionBadges.map((id) => this.badgeHtml(id)).join("");
    this.host.innerHTML = `
      <div class="av-vq av-vq-summary">
        <h2 tabindex="-1" data-vq-heading>${esc(c.summaryTitle)}</h2>
        ${this.checkpointResult === null ? "" : `<p class="av-synth-feedback ${this.checkpointResult.passed ? "is-valid" : "is-invalid"}" role="status" data-vq-checkpoint-result>${esc(this.checkpointResult.passed ? EXTRA[this.lang].checkpointPassed(this.checkpointResult.score) : EXTRA[this.lang].checkpointFailed(this.checkpointResult.score))}</p>`}
        ${this.bossWon === null ? "" : `<p class="av-synth-feedback ${this.bossWon ? "is-valid" : "is-invalid"}" role="status" data-vq-boss-result>${esc(this.bossWon ? c.bossVictory : c.bossDefeat)}</p>`}
        <ul class="av-vq-summary-list">
          <li data-vq-summary-score>${esc(c.sessionStats(this.sessionRight, this.session.length))}</li>
          <li data-vq-summary-xp>${esc(c.xpGain(this.sessionXp))}</li>
          ${this.levelUps.map((n) => `<li>${esc(c.levelUp(n))}</li>`).join("")}
          ${this.goalMetNow ? `<li>${esc(c.goalMet)}</li>` : ""}
        </ul>
        ${badges ? `<h3>${esc(c.newBadge)}</h3><ul class="av-vq-badges">${badges}</ul>` : ""}
        <button type="button" class="av-btn av-btn-primary" data-vq-home>${esc(c.back)}</button>
      </div>`;
    this.host.querySelector("[data-vq-home]")?.addEventListener("click", () => this.goHome());
    this.focusStep("[data-vq-heading]");
  }
}
