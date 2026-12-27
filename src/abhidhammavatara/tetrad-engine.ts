import { PARAMATTHA_TILES_170 } from "./synthesis-catalog.js";
import type { ParamatthaTileSpec, TileEdgeSide } from "./synthesis-types.js";
import { applyVerseOutcome, isDue, type ExerciseResult, type Rng } from "./verse-quest-engine.js";
import { recordConfusion, spreadConfusables } from "./confusion-engine.js";
import type { VerseQuestProgress, VerseState } from "./verse-quest-types.js";
import type { AvataraLang } from "./types.js";

/** The four analytical criteria, in border order (top → right → bottom → left). */
export const TETRAD_SIDES: readonly TileEdgeSide[] = ["top", "right", "bottom", "left"];

export const TETRAD_LABELS: Readonly<Record<TileEdgeSide, Readonly<Record<AvataraLang, string>>>> = {
  top: { pt: "Característica (lakkhaṇa)", en: "Characteristic (lakkhaṇa)", es: "Característica (lakkhaṇa)" },
  right: { pt: "Função (rasa)", en: "Function (rasa)", es: "Función (rasa)" },
  bottom: { pt: "Manifestação (paccupaṭṭhāna)", en: "Manifestation (paccupaṭṭhāna)", es: "Manifestación (paccupaṭṭhāna)" },
  left: { pt: "Causa próxima (padaṭṭhāna)", en: "Proximate cause (padaṭṭhāna)", es: "Causa próxima (padaṭṭhāna)" },
};

export interface TetradItem {
  readonly key: string;
  readonly tileId: string;
  readonly side: TileEdgeSide;
}

/** Levels reused from the verse ladder: 1 = recognised by choice, 3 = typed from memory. */
export const TETRAD_CHOOSE_LEVEL = 1;
export const TETRAD_TYPE_LEVEL = 3;
export const TETRAD_SESSION = 10;

const TILE = new Map(PARAMATTHA_TILES_170.map((t) => [t.id, t]));

export function tetradKey(tileId: string, side: TileEdgeSide): string {
  return `${tileId}:${side}`;
}

export function allTetradItems(): readonly TetradItem[] {
  return PARAMATTHA_TILES_170.flatMap((t) => TETRAD_SIDES.map((side) => ({ key: tetradKey(t.id, side), tileId: t.id, side })));
}

export function tetradTile(item: TetradItem): ParamatthaTileSpec {
  return TILE.get(item.tileId)!;
}

/** Choose-mode for new items; once a choice has been passed (level ≥ 1) the item is asked in typed recall. */
export function tetradModeFor(state: VerseState | undefined): "choose" | "type" {
  return state && state.level >= 1 ? "type" : "choose";
}

export function tetradMastered(state: VerseState | undefined): boolean {
  return !!state && state.level >= TETRAD_TYPE_LEVEL && state.intervalDays >= 14;
}

/** Four answers for the "choose" mode: the true attribute plus three from other tiles of the same criterion. */
export function tetradChoices(item: TetradItem, lang: AvataraLang, rng: Rng = Math.random): string[] {
  const tile = tetradTile(item);
  const correct = tile.edges[item.side].attribute[lang];
  const pool = PARAMATTHA_TILES_170.filter((t) => t.id !== item.tileId)
    .map((t) => t.edges[item.side].attribute[lang])
    .filter((text, i, all) => text !== correct && all.indexOf(text) === i);
  const picked: string[] = [];
  const copy = [...pool];
  while (picked.length < 3 && copy.length > 0) {
    const j = Math.floor(rng() * copy.length);
    picked.push(copy.splice(j, 1)[0]!);
  }
  const all = [correct, ...picked];
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [all[i], all[j]] = [all[j]!, all[i]!];
  }
  return all;
}

/** Strips everything but letters and folds diacritics, so "saṅghaṭṭana rasa" and "sanghattanarasa" compare equal. */
export function foldTerm(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}]+/gu, "").toLowerCase();
}

/** Accepts the whole label or any one of its segments (labels may list several formulas, separated by "·"). */
export function acceptTerm(typed: string, paliLabel: string): boolean {
  const t = foldTerm(typed);
  if (t.length === 0) return false;
  if (t === foldTerm(paliLabel)) return true;
  return paliLabel.split(/[·/,;]/).some((seg) => foldTerm(seg) !== "" && foldTerm(seg) === t);
}

export function evaluateTetradChoose(item: TetradItem, lang: AvataraLang, chosenText: string): ExerciseResult {
  const ok = chosenText === tetradTile(item).edges[item.side].attribute[lang];
  return { passed: ok, accuracy: ok ? 1 : 0, exact: ok };
}

export function evaluateTetradType(item: TetradItem, typed: string): ExerciseResult {
  const ok = acceptTerm(typed, tetradTile(item).edges[item.side].paliLabel);
  return { passed: ok, accuracy: ok ? 1 : 0, exact: ok };
}

/** Due items first, then new items; sides are interleaved so one criterion does not come in a block. */
export function buildTetradSession(
  progress: VerseQuestProgress,
  now: number,
  size: number = TETRAD_SESSION,
  rng: Rng = Math.random
): TetradItem[] {
  const all = allTetradItems();
  const due = all
    .filter((it) => isDue(progress.tetrads[it.key], now))
    .sort((a, b) => progress.tetrads[a.key]!.dueAt - progress.tetrads[b.key]!.dueAt);
  const fresh = all.filter((it) => progress.tetrads[it.key] === undefined);
  const ordered = [...due.slice(0, size)];
  if (ordered.length < size) {
    const bySide = new Map<TileEdgeSide, TetradItem[]>(TETRAD_SIDES.map((s) => [s, [] as TetradItem[]]));
    for (const it of fresh) bySide.get(it.side)!.push(it);
    // shuffle each side lightly so a new session does not always start with the same tiles
    for (const list of bySide.values()) {
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [list[i], list[j]] = [list[j]!, list[i]!];
      }
    }
    while (ordered.length < size && [...bySide.values()].some((l) => l.length > 0)) {
      for (const side of TETRAD_SIDES) {
        const next = bySide.get(side)!.shift();
        if (next && ordered.length < size) ordered.push(next);
      }
    }
  }
  return spreadConfusables(ordered, (it) => it.key, progress.confusions);
}

/** Key of the criterion whose attribute text was chosen instead, for a wrong choice on the same side. */
export function tetradKeyForText(item: TetradItem, lang: AvataraLang, text: string): string | undefined {
  const hit = PARAMATTHA_TILES_170.find((t) => t.edges[item.side].attribute[lang] === text);
  return hit ? tetradKey(hit.id, item.side) : undefined;
}

/** The same answer in another language, so a question on screen can follow a change of the interface language. */
export function translateTetradChoice(item: TetradItem, text: string, from: AvataraLang, to: AvataraLang): string {
  const own = tetradTile(item);
  const tile =
    own.edges[item.side].attribute[from] === text
      ? own
      : PARAMATTHA_TILES_170.find((t) => t.edges[item.side].attribute[from] === text);
  return tile ? tile.edges[item.side].attribute[to] : text;
}

export function applyTetradOutcome(
  progress: VerseQuestProgress,
  item: TetradItem,
  level: number,
  result: ExerciseResult,
  now: number,
  confusedWith?: string
): VerseQuestProgress {
  const state = applyVerseOutcome(progress.tetrads[item.key], level as 1 | 2 | 3 | 4 | 5, result, now);
  const confusions =
    confusedWith !== undefined && !result.passed
      ? recordConfusion(progress.confusions, item.key, confusedWith)
      : progress.confusions;
  return { ...progress, tetrads: { ...progress.tetrads, [item.key]: state }, confusions };
}

export function countTetradMastered(progress: VerseQuestProgress): number {
  return Object.values(progress.tetrads).filter(tetradMastered).length;
}
