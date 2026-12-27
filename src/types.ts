export interface Segment {
  id: number;
  rend: string;
  paranum: string | null;
  pali: string;
  en: string;
  pt: string;
  es: string;
  notes?: string[];
  notes_es?: string[];
  notes_en?: string[];
}

export interface TocEntry {
  id: number;
  rend: string;
  text: string;
  pt?: string;
  es?: string;
  chunk?: number;
}

export interface WorkPart {
  label: string;
  files: string[];
  toc: TocEntry[];
  count: number;
  chunkStarts?: number[];
}

export interface WorkEntry {
  id: string;
  title: string;
  parts: Record<string, WorkPart>;
  languages?: ("en" | "pt" | "es")[];
  /** Contemporary Commentaries only: author name, as printed in the source. */
  author?: string;
  /** Contemporary Commentaries only: which emphasis subgroup the work belongs to. */
  emphasis?: "vipassana" | "abhidhamma";
}

export interface Manifest {
  groups: Record<string, WorkEntry[]>;
}

export type TranslationLang = "en" | "pt" | "es";
export type UiLang = "pt" | "en" | "es";
export type CommentaryMode = "en" | "en+pt" | "en+es" | "pt" | "es";

export interface Settings {
  translationLang: TranslationLang;
  uiLang: UiLang;
  fontSize: number;
  showPali: boolean;
  showTranslation: boolean;
  commentaryMode: CommentaryMode;
}

export interface HistoryEntry {
  workId: string;
  partKey: string;
  chunk: number;
  title: string;
  ts: number;
}

export interface BookmarkEntry {
  workId: string;
  partKey: string;
  segId: number;
  chunk: number;
  snippet: string;
  ts: number;
}

export interface DictEntry {
  h: string;
  pos?: string;
  en: string;
  pt: string;
  es: string;
  root?: string;
  syn?: string[];
  usage?: string;
  freq?: number;
}

export interface CommonDictData {
  meta: { version: number; language: string[]; source: string; count: number };
  entries: DictEntry[];
}

export interface DictSense {
  id: string;
  pos?: string;
  grammar?: string;
  root?: string;
  en: string;
  pt: string;
  es: string;
  syn?: string;
  ant?: string;
}

export interface DictRootInfo {
  en: string;
  pt: string;
  es: string;
  sanskrit?: string;
  sanskrit_en?: string;
  sanskrit_pt?: string;
  sanskrit_es?: string;
}

export interface CoreDictEntry {
  h: string;
  freq: number;
  pct: number;
  usage?: string;
  senses: DictSense[];
}

export interface CoreDictData {
  meta: {
    version?: number;
    stage?: number;
    stage_metric?: string;
    pct_target?: number;
    pct_covered?: number;
    total_corpus_tokens?: number;
    language?: string[];
    source?: string;
    count?: number;
    description?: string;
    corpus_total_tokens?: number;
    corpus_unique_words?: number;
    entry_count?: number;
    root_count?: number;
    form_count?: number;
  };
  roots: Record<string, DictRootInfo>;
  entries: CoreDictEntry[];
  forms?: Record<string, string>;
}

export interface SearchHit {
  workId: string;
  partKey: string;
  chunk: number;
  segId: number;
  snippet: string;
}

/** data/search/index.json, written by scripts/build_search_index.py. */
export interface SearchIndex {
  version: number;
  blockSize: number;
  blocks: number;
  /** [workId, partKey] by part number. */
  parts: Array<[string, string]>;
  /** First letter without diacritics → file with that letter's words. */
  shards: Record<string, string>;
}

/** Word → number of its first segment, then the distance from each segment to the next. */
export type SearchPostings = Record<string, number[]>;

/** [part number, chunk, segment id, snippet] */
export type SearchRecord = [part: number, chunk: number, segId: number, snippet: string];
