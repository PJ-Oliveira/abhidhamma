import type { UiLang } from "../types.js";
import type { AvataraSynthesisProgress } from "./synthesis-types.js";
import type { VerseQuestProgress } from "./verse-quest-types.js";

export type AvataraLang = UiLang;

export type LocalizedText = Readonly<Record<AvataraLang, string>>;

export type MacroActId = "act1_citta_matrix" | "act2_rupa_dialectics" | "act3_samatha_abhinna" | "act4_vipassana_patthana";

export type StudyDimension = "mula_gatha" | "tetrad_simile" | "numerical_method" | "tika_bridge";

export type CommentaryLayer = "mula" | "purana_tika" | "abhinava_tika";

export type AvataraGameMode = "gatha_forge" | "ekavidhadi_matrix" | "codana_arena" | "lakkhana_upama";

export type AvataraSectionTab = "study" | "game" | "synthesis" | "quest" | "anki";

export interface CorpusExcerpt {
  readonly segId: number;
  readonly layer: CommentaryLayer;
  readonly rend: string;
  readonly pali: string;
  readonly text: LocalizedText;
}

export interface LakkhanaTetrad {
  readonly lakkhana: LocalizedText;
  readonly rasa: LocalizedText;
  readonly paccupatthana: LocalizedText;
  readonly padatthana: LocalizedText;
}

export interface ExegeticalUnit {
  readonly id: string;
  readonly chapter: number;
  readonly order: number;
  readonly title: LocalizedText;
  readonly paliHeading: string;
  readonly summary: LocalizedText;
  readonly mulaExcerpt: CorpusExcerpt;
  readonly puranaExcerpt?: CorpusExcerpt;
  readonly abhinavaExcerpt?: CorpusExcerpt;
  readonly exegeticalBridge: LocalizedText;
  readonly tetrad?: LakkhanaTetrad;
  readonly simile?: LocalizedText;
}

export interface AvataraSrsCard {
  readonly id: string;
  readonly chapter: number;
  readonly unitId: string;
  readonly dimension: StudyDimension;
  readonly paliTerm: string;
  readonly prompt: LocalizedText;
  readonly answer: LocalizedText;
  readonly mulaAnchor: string;
  readonly puranaGloss?: LocalizedText;
  readonly abhinavaNote?: LocalizedText;
  readonly sourceSegIds: Readonly<{
    mula: number;
    purana?: number;
    abhinava?: number;
  }>;
}

export interface GathaForgeChallenge {
  readonly id: string;
  readonly chapter: number;
  readonly paliGatha: string;
  readonly maskedGatha: string;
  readonly missingTokens: readonly string[];
  readonly tokenOptions: readonly string[];
  readonly translation: LocalizedText;
  readonly tikaPrompt: LocalizedText;
  readonly tikaOptions: readonly LocalizedText[];
  readonly correctTikaIndex: number;
  readonly explanation: LocalizedText;
  readonly mulaSegId: number;
  readonly tikaSegId?: number;
}

export interface EkavidhadiMatrixChallenge {
  readonly id: string;
  readonly chapter: number;
  readonly foldLabel: LocalizedText;
  readonly prompt: LocalizedText;
  readonly paliContext: string;
  readonly options: readonly LocalizedText[];
  readonly correctIndex: number;
  readonly explanation: LocalizedText;
  readonly numericalFormula: string;
  readonly mulaSegId: number;
}

export interface CodanaArenaChallenge {
  readonly id: string;
  readonly chapter: number;
  readonly debateTitle: LocalizedText;
  readonly opponentThesis: LocalizedText;
  readonly paliObjection: string;
  readonly fallacyDiagnosisOptions: readonly LocalizedText[];
  readonly correctFallacyIndex: number;
  readonly refutationOptions: readonly LocalizedText[];
  readonly correctRefutationIndex: number;
  readonly tikaAuthority: LocalizedText;
  readonly mulaSegId: number;
  readonly tikaSegId?: number;
}

export interface LakkhanaUpamaChallenge {
  readonly id: string;
  readonly chapter: number;
  readonly variant: "tetrad" | "simile";
  readonly clueLabel: LocalizedText;
  readonly clueText: LocalizedText;
  readonly paliClue: string;
  readonly options: readonly LocalizedText[];
  readonly correctIndex: number;
  readonly explanation: LocalizedText;
  readonly mulaSegId: number;
}

export interface AvataraChapterMeta {
  readonly chapter: number;
  readonly act: MacroActId;
  readonly paliTitle: string;
  readonly paliSubhead: string;
  readonly title: LocalizedText;
  readonly focus: LocalizedText;
  readonly verseRange: string;
  readonly mulaSegStart: number;
  readonly mulaSegEnd: number;
  readonly puranaSegStart: number;
  readonly puranaSegEnd: number;
  readonly abhinavaSegStart: number;
  readonly abhinavaSegEnd: number;
  readonly keyFeatures: readonly LocalizedText[];
}

export interface MacroActMeta {
  readonly id: MacroActId;
  readonly order: number;
  readonly chapterStart: number;
  readonly chapterEnd: number;
  readonly paliTitle: string;
  readonly title: LocalizedText;
  readonly description: LocalizedText;
}

export interface AvataraDataset {
  readonly schemaVersion: 1;
  readonly generatedAt: string;
  readonly acts: readonly MacroActMeta[];
  readonly chapters: readonly AvataraChapterMeta[];
  readonly units: readonly ExegeticalUnit[];
  readonly cards: readonly AvataraSrsCard[];
  readonly games: Readonly<{
    gathaForge: readonly GathaForgeChallenge[];
    ekavidhadiMatrix: readonly EkavidhadiMatrixChallenge[];
    codanaArena: readonly CodanaArenaChallenge[];
    lakkhanaUpama: readonly LakkhanaUpamaChallenge[];
  }>;
}

// ── Study SRS State ─────────────────────────────────────────────────────────

/** 1 = Again, 2 = Hard, 3 = Good, 4 = Easy */
export type AvataraRating = 1 | 2 | 3 | 4;

export type AvataraCardPhase = "new" | "learning" | "review" | "relearning";

export interface AvataraSrsCardState {
  readonly cardId: string;
  readonly phase: AvataraCardPhase;
  /** Exercise level on the shared ladder (0–5), the same scheduler used by the verse quest. */
  readonly level: number;
  readonly intervalDays: number;
  /** Kept for data compatibility; the ladder decides the interval now. */
  readonly easeFactor: number;
  readonly reps: number;
  readonly lapses: number;
  readonly dueAt: number;
  readonly lastReviewAt: number;
}

export interface ExegeticalNote {
  readonly unitId: string;
  readonly text: string;
  readonly updatedAt: number;
}

export interface StudyStats {
  readonly totalReviews: number;
  readonly reviewedToday: number;
  readonly correctToday: number;
  readonly streakDays: number;
  readonly lastStudyDate: string;
}

// ── Game Progress & Telemetry ───────────────────────────────────────────────

export interface GameChallengeRecord {
  readonly challengeId: string;
  readonly mode: AvataraGameMode;
  readonly chapter: number;
  readonly attempts: number;
  readonly correct: number;
  readonly bestScore: number;
  readonly mastered: boolean;
  readonly lastPlayedAt: number;
}

export interface GameModeStats {
  readonly played: number;
  readonly correct: number;
  readonly totalScore: number;
  readonly bestStreak: number;
  readonly currentStreak: number;
  readonly lastPlayedAt: number;
}

export interface GameSessionHistoryEntry {
  readonly id: string;
  readonly mode: AvataraGameMode;
  readonly chapterFilter: number | null;
  readonly score: number;
  readonly correct: number;
  readonly total: number;
  readonly playedAt: number;
}

export interface AvataraGameProgress {
  readonly records: Readonly<Record<string, GameChallengeRecord>>;
  readonly modeStats: Readonly<Record<AvataraGameMode, GameModeStats>>;
  readonly missedQueue: readonly string[];
  readonly recentSessions: readonly GameSessionHistoryEntry[];
}

// ── Persisted Snapshot & JSON Portability Schema ────────────────────────────

export interface AvataraProgressSnapshot {
  readonly schemaVersion: 1;
  readonly module: "study-abhidhammavatara";
  readonly updatedAt: number;
  readonly readUnitIds: readonly string[];
  readonly cardStates: Readonly<Record<string, AvataraSrsCardState>>;
  readonly studyStats: StudyStats;
  readonly notes: Readonly<Record<string, ExegeticalNote>>;
  readonly game: AvataraGameProgress;
  readonly synthesis?: AvataraSynthesisProgress;
  readonly verseQuest?: VerseQuestProgress;
}

export interface AvataraProgressMetaMirror {
  readonly schemaVersion: 1;
  readonly updatedAt: number;
  readonly readUnitsCount: number;
  readonly reviewedCardsCount: number;
  readonly totalGameScore: number;
  readonly streakDays: number;
}

export type ImportStrategy = "merge" | "replace";
